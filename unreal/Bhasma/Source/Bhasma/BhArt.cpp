#include "BhArt.h"
#include "Sim/BhCore.h"
#include "GameFramework/Actor.h"
#include "Components/SceneComponent.h"
#include "Components/PrimitiveComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/HierarchicalInstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "HAL/IConsoleManager.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "UObject/UnrealType.h"
#include "UObject/UObjectGlobals.h"

namespace {
FString U8(const std::string& S) { return FString(UTF8_TO_TCHAR(S.c_str())); }
// a JSON value as the text Unreal's property importer reads
FString AsText(const bh::Json& V) {
	switch (V.kind) {
	case bh::Json::JBool: return V.flag ? TEXT("True") : TEXT("False");
	case bh::Json::JNum: return FString::SanitizeFloat(V.num);
	case bh::Json::JStr: return U8(V.str);
	case bh::Json::JArr: { // [r,g,b] or [r,g,b,a] is a linear colour, [x,y,z] elsewhere is given as a string
		FString S = TEXT("(");
		static const TCHAR* Names[] = { TEXT("R"), TEXT("G"), TEXT("B"), TEXT("A") };
		for (size_t i = 0; i < V.arr.size() && i < 4; i++) S += FString::Printf(TEXT("%s%s=%s"), i ? TEXT(",") : TEXT(""), Names[i], *FString::SanitizeFloat(V.arr[i].num));
		if (V.arr.size() == 3) S += TEXT(",A=1");
		return S + TEXT(")");
	}
	default: return FString();
	}
}
// web metres (x, y up, z) -> Unreal centimetres (x, z, y up)
FVector Pos(const bh::Json& P) { return FVector(P[size_t(0)].n() * 100.0, P[size_t(2)].n() * 100.0, P[size_t(1)].n() * 100.0); }
}

FBhArt::FBhArt(AActor* InScene, int32 InLevel) : Scene(InScene), Level(InLevel) {}

FString FBhArt::Dir() {
	FString D;
	if (FParse::Value(FCommandLine::Get(), TEXT("BhasmaArtDir="), D) && !D.IsEmpty()) return D;
	return FPaths::ProjectContentDir() / TEXT("Bhasma/art");
}
bool FBhArt::Exists(int32 Level) {
	return !FParse::Param(FCommandLine::Get(), TEXT("BhasmaGrey")) && FPaths::FileExists(Dir() / FString::Printf(TEXT("l%d/look.json"), Level));
}
FString FBhArt::File(const TCHAR* Name) const {
	const FString A = Dir() / FString::Printf(TEXT("l%d"), Level) / Name;
	if (FPaths::FileExists(A)) return A;
	return FPaths::ProjectContentDir() / TEXT("Bhasma/art") / FString::Printf(TEXT("l%d"), Level) / Name; // generated files live with the content
}

void FBhArt::AddReferencedObjects(FReferenceCollector& Collector) {
	Collector.AddReferencedObjects(Made);
	Collector.AddReferencedObjects(Keep);
	for (auto& KV : Named) Collector.AddReferencedObject(KV.Value);
}

UActorComponent* FBhArt::Find(const FString& Name) const {
	const TObjectPtr<UActorComponent>* C = Named.Find(Name);
	return C ? C->Get() : nullptr;
}

void FBhArt::Clear() {
	for (UActorComponent* C : Made) if (IsValid(C)) C->DestroyComponent();
	Made.Reset(); Named.Reset(); Keep.Reset(); Problems.Reset();
	Components = MeshKinds = Instances = 0;
}

bool FBhArt::LoadFile(const TCHAR* Name, bh::Json& Out, FString& Error) const {
	FString Text; const FString Path = File(Name);
	if (!FFileHelper::LoadFileToString(Text, *Path)) { Error = TEXT("Cannot read ") + Path; return false; }
	std::string Err;
	if (!bh::Json::parse(std::string(TCHAR_TO_UTF8(*Text)), Out, &Err)) { Error = Path + TEXT(": ") + U8(Err); return false; }
	return true;
}

void FBhArt::SetProps(UObject* Obj, const bh::Json& Props, const FString& Who) {
	for (const auto& KV : Props.obj) {
		const FString Key = U8(KV.first);
		FProperty* P = FindFProperty<FProperty>(Obj->GetClass(), FName(*Key));
		if (!P) { Problems.Add(FString::Printf(TEXT("%s: no property %s on %s"), *Who, *Key, *Obj->GetClass()->GetName())); continue; }
		const FString Text = AsText(KV.second);
		if (!P->ImportText_Direct(*Text, P->ContainerPtrToValuePtr<void>(Obj), Obj, PPF_None))
			Problems.Add(FString::Printf(TEXT("%s: cannot read %s = %s"), *Who, *Key, *Text));
		else if (FObjectPropertyBase* OP = CastField<FObjectPropertyBase>(P)) { // an asset path that resolves to nothing is silent otherwise
			if (KV.second.kind == bh::Json::JStr && !KV.second.str.empty() && !OP->GetObjectPropertyValue(P->ContainerPtrToValuePtr<void>(Obj)))
				Problems.Add(FString::Printf(TEXT("%s: %s names an asset that does not load: %s"), *Who, *Key, *Text));
		}
	}
}

UActorComponent* FBhArt::Spawn(const bh::Json& J) {
	AActor* A = Scene.Get();
	const FString Name = U8(J["name"].s()), ClassPath = U8(J["class"].s());
	UClass* Cls = FindObject<UClass>(nullptr, *ClassPath);
	if (!Cls) Cls = LoadObject<UClass>(nullptr, *ClassPath);
	if (!Cls || !Cls->IsChildOf(UActorComponent::StaticClass())) { Problems.Add(FString::Printf(TEXT("%s: no component class %s"), *Name, *ClassPath)); return nullptr; }
	UActorComponent* C = NewObject<UActorComponent>(A, Cls);
	USceneComponent* SC = Cast<USceneComponent>(C);
	if (SC) { SC->SetMobility(EComponentMobility::Movable); SC->SetupAttachment(A->GetRootComponent()); }
	SetProps(C, J["props"], Name);
	if (SC) {
		if (J.has("pos")) SC->SetRelativeLocation(Pos(J["pos"]));
		if (J.has("rot")) SC->SetRelativeRotation(FRotator(J["rot"][size_t(0)].n(), J["rot"][size_t(1)].n(), J["rot"][size_t(2)].n())); // pitch, yaw, roll in degrees
		if (J.has("dir")) SC->SetRelativeRotation((-Pos(J["dir"])).Rotation()); // a light that shines from this direction (web axes)
		if (J.has("scale")) SC->SetRelativeScale3D(J["scale"].kind == bh::Json::JArr ? FVector(J["scale"][size_t(0)].n(1), J["scale"][size_t(1)].n(1), J["scale"][size_t(2)].n(1)) : FVector(J["scale"].n(1)));
	}
	if (UPrimitiveComponent* PC = Cast<UPrimitiveComponent>(C)) PC->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	C->RegisterComponent();
	if (J.has("mid")) { // parameters of the component's first material, set on an instance made here: numbers and [r, g, b] colours
		UPrimitiveComponent* PC = Cast<UPrimitiveComponent>(C);
		UMaterialInstanceDynamic* M = PC ? PC->CreateDynamicMaterialInstance(0) : nullptr;
		if (!M) Problems.Add(Name + TEXT(": no material to set parameters on"));
		else {
			Keep.Add(M);
			for (const auto& KV : J["mid"].obj) {
				if (KV.second.kind == bh::Json::JNum) M->SetScalarParameterValue(FName(*U8(KV.first)), float(KV.second.num));
				else if (KV.second.kind == bh::Json::JArr) M->SetVectorParameterValue(FName(*U8(KV.first)), FLinearColor(float(KV.second[size_t(0)].n()), float(KV.second[size_t(1)].n()), float(KV.second[size_t(2)].n()), float(KV.second[size_t(3)].n(1))));
			}
		}
	}
	Made.Add(C); Components++;
	if (!Name.IsEmpty()) Named.Add(Name, C);
	return C;
}

// One mesh, many places. "at" is a flat list, nine numbers each: x, y, z (web metres), yaw, pitch, roll (degrees), scale x, y, z.
void FBhArt::AddInstances(const bh::Json& J) {
	AActor* A = Scene.Get();
	const FString Path = U8(J["mesh"].s());
	UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, *Path);
	if (!Mesh) { Problems.Add(TEXT("no mesh ") + Path); return; }
	const bool bTree = J["hism"].truthy(); // many instances over a wide area: culled in clusters
	UInstancedStaticMeshComponent* C = bTree ? NewObject<UHierarchicalInstancedStaticMeshComponent>(A) : NewObject<UInstancedStaticMeshComponent>(A);
	C->SetMobility(EComponentMobility::Static);
	C->SetupAttachment(A->GetRootComponent());
	C->SetStaticMesh(Mesh);
	C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	size_t Slot = 0;
	for (const bh::Json& M : J["materials"].arr) {
		if (M.kind == bh::Json::JStr && !M.str.empty()) {
			UMaterialInterface* Mat = LoadObject<UMaterialInterface>(nullptr, *U8(M.str));
			if (Mat) { C->SetMaterial(int32(Slot), Mat); Keep.Add(Mat); } else Problems.Add(TEXT("no material ") + U8(M.str));
		}
		Slot++;
	}
	SetProps(C, J["props"], Path);
	const std::vector<bh::Json>& At = J["at"].arr;
	TArray<FTransform> T; T.Reserve(int32(At.size() / 9));
	for (size_t i = 0; i + 8 < At.size(); i += 9)
		T.Add(FTransform(FRotator(At[i + 4].num, At[i + 3].num, At[i + 5].num), FVector(At[i].num * 100.0, At[i + 2].num * 100.0, At[i + 1].num * 100.0), FVector(At[i + 6].num, At[i + 7].num, At[i + 8].num)));
	C->RegisterComponent();
	C->AddInstances(T, false, true);
	Made.Add(C); Keep.Add(Mesh); MeshKinds++; Instances += T.Num();
}

bool FBhArt::Build(FString& Error) {
	Clear();
	if (!Scene.IsValid()) { Error = TEXT("no scene actor"); return false; }
	bh::Json Look, SceneJ;
	if (!LoadFile(TEXT("look.json"), Look, Error)) return false;
	LookStamp = IFileManager::Get().GetTimeStamp(*File(TEXT("look.json")));
	const bool bScene = FPaths::FileExists(File(TEXT("scene.json")));
	if (bScene && !LoadFile(TEXT("scene.json"), SceneJ, Error)) return false;
	SceneStamp = bScene ? IFileManager::Get().GetTimeStamp(*File(TEXT("scene.json"))) : FDateTime();

	for (const auto& KV : Look["cvars"].obj)
		if (IConsoleVariable* V = IConsoleManager::Get().FindConsoleVariable(*U8(KV.first))) V->Set(*AsText(KV.second), ECVF_SetByCode);
		else Problems.Add(TEXT("no console variable ") + U8(KV.first));
	SimLightScale = Look["simLights"]["scale"].n(1.0);
	SimLightRadius = Look["simLights"]["sourceRadius"].n(12.0);
	bSimLightVolumetric = !Look["simLights"].has("volumetric") || Look["simLights"]["volumetric"].truthy();
	Exposure = Look["exposure"].n(-1.5);
	FxGain = Look["fx"]["gain"].n(6.0); FxSmoke = Look["fx"]["smoke"].n(1.0);
	bHideGreyBox = SceneJ["hideGreyBox"].truthy() || Look["hideGreyBox"].truthy();
	HideParts.Reset();
	for (const bh::Json& P : SceneJ["hideParts"].arr) HideParts.Add(U8(P.s()));
	for (const bh::Json& C : Look["components"].arr) Spawn(C);
	for (const bh::Json& C : SceneJ["components"].arr) Spawn(C);
	for (const bh::Json& M : SceneJ["meshes"].arr) AddInstances(M);
	Builds++;
	for (const FString& P : Problems) UE_LOG(LogTemp, Error, TEXT("Bhasma art: %s"), *P);
	UE_LOG(LogTemp, Display, TEXT("Bhasma art: level %d, %d components, %d mesh kinds, %d instances, %d problems"), Level, Components, MeshKinds, Instances, Problems.Num());
	return true;
}

void FBhArt::Tick(float Delta) {
	if ((CheckT += Delta) < 0.5) return;
	CheckT = 0;
	const FDateTime L = IFileManager::Get().GetTimeStamp(*File(TEXT("look.json")));
	const FDateTime S = FPaths::FileExists(File(TEXT("scene.json"))) ? IFileManager::Get().GetTimeStamp(*File(TEXT("scene.json"))) : FDateTime();
	if (L == LookStamp && S == SceneStamp) return;
	FString Err;
	if (!Build(Err)) { LookStamp = L; SceneStamp = S; UE_LOG(LogTemp, Error, TEXT("Bhasma art: %s"), *Err); Problems.Add(Err); } // keep the stamp: do not retry a broken file every half second
}
