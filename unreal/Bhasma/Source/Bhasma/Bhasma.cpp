#include "Bhasma.h"
#include "Sim/BhGame.h"
#include "Sim/BhBot.h"
#include "Modules/ModuleManager.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Engine/Engine.h"
#include "EngineGlobals.h"
#include "Engine/LocalPlayer.h"
#include "Engine/GameViewportClient.h"
#include "Materials/MaterialInterface.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "GameFramework/GameUserSettings.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "HAL/PlatformMisc.h"
#include "HAL/FileManager.h"
#include "UnrealClient.h"
#include "Fonts/CompositeFont.h"
#include "Fonts/SlateFontInfo.h"
#include "Styling/CoreStyle.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/SOverlay.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SCanvas.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Images/SImage.h"
#include "Widgets/Text/STextBlock.h"
#include "Widgets/Notifications/SProgressBar.h"

IMPLEMENT_PRIMARY_GAME_MODULE(FDefaultGameModuleImpl, Bhasma, "Bhasma");

namespace {
const FLinearColor Cream(0.89f, 0.85f, 0.73f, 1), Gold(0.70f, 0.51f, 0.26f, 1);
const double StepDt = 1.0 / 60.0;
// Another level is another load of the map, as it is another page load in the web game. These say what the
// next load should run: which level, and whether to go straight in without the start menu.
int32 GNextLevel = 0;
bool GNextGo = false;
bool GTravelTested = false; // -BhasmaTravelTo= has done its one move

// web metres (x, y up, z) -> Unreal centimetres (x, z, y up)
FVector ToUE(const bh::V3& P) { return FVector(P.x * 100.0, P.z * 100.0, P.y * 100.0); }
FString Utf8(const std::string& S) { return FString(UTF8_TO_TCHAR(S.c_str())); }
FLinearColor Hex(const std::string& S, const FLinearColor& Fallback = FLinearColor::Gray) {
	return S.size() == 7 && S[0] == '#' ? FLinearColor::FromSRGBColor(FColor::FromHex(Utf8(S))) : Fallback;
}
FString ContentFile(const TCHAR* Name) { return FPaths::ProjectContentDir() / TEXT("Bhasma") / Name; }
bool LoadJson(const TCHAR* Name, bh::Json& Out, FString& Error) {
	FString Text;
	const FString Path = ContentFile(Name);
	if (!FFileHelper::LoadFileToString(Text, *Path)) { Error = TEXT("Cannot read ") + Path; return false; }
	std::string Err;
	if (!bh::Json::parse(std::string(TCHAR_TO_UTF8(*Text)), Out, &Err)) { Error = Path + TEXT(": ") + Utf8(Err); return false; }
	return true;
}

// A cube stretched from A to B (web metres).
void Segment(UStaticMeshComponent* C, const bh::V3& A, const bh::V3& B, float Thick, float ThickY = -1) {
	const FVector P0 = ToUE(A), P1 = ToUE(B), D = P1 - P0;
	const double Len = FMath::Max(D.Size(), 1.0);
	C->SetWorldLocationAndRotation((P0 + P1) * 0.5, FRotationMatrix::MakeFromX(D.GetSafeNormal(1e-4, FVector::ForwardVector)).Rotator());
	C->SetWorldScale3D(FVector(Len / 100.0, Thick, ThickY < 0 ? Thick : ThickY));
}

TSharedPtr<const FCompositeFont> MakeFont(const TCHAR* Latin, const TCHAR* LatinExt) {
	const FString Dir = FPaths::ProjectContentDir() / TEXT("Bhasma/Fonts");
	TSharedRef<FCompositeFont> F = MakeShared<FCompositeFont>(TEXT("Default"), Dir / Latin, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	FCompositeSubFont& Ext = F->SubTypefaces.AddDefaulted_GetRef();
	Ext.CharacterRanges.Add(FInt32Range(0x0100, 0x0250));
	Ext.Typeface.AppendFont(TEXT("Default"), Dir / LatinExt, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	// The web fonts have no dotted transliteration letters (the s in Dhumraksa), and neither have the engine's.
	// The browser falls back to the system serif; do the same with the copy already on this PC.
	const FString SystemSerif = FPlatformMisc::GetEnvironmentVariable(TEXT("WINDIR")) / TEXT("Fonts/timesbd.ttf");
	if (FPaths::FileExists(SystemSerif)) {
		FCompositeSubFont& More = F->SubTypefaces.AddDefaulted_GetRef();
		More.CharacterRanges.Add(FInt32Range(0x1E00, 0x1F00));
		More.Typeface.AppendFont(TEXT("Default"), SystemSerif, EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	}
	FCompositeSubFont& Kn = F->SubTypefaces.AddDefaulted_GetRef();
	Kn.CharacterRanges.Add(FInt32Range(0x0C80, 0x0D00));
	Kn.CharacterRanges.Add(FInt32Range(0x200C, 0x200E));
	Kn.CharacterRanges.Add(FInt32Range(0x25CC, 0x25CD));
	Kn.Typeface.AppendFont(TEXT("Default"), Dir / TEXT("NotoSerifKannada-800.ttf"), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
	return F;
}
} // namespace

// ============================ HUD ============================
class SBhHud : public SCompoundWidget {
public:
	SLATE_BEGIN_ARGS(SBhHud) {}
		SLATE_ARGUMENT(TWeakObjectPtr<ABhController>, Owner)
	SLATE_END_ARGS()

	void Construct(const FArguments& Args) {
		Owner = Args._Owner;
		Body = MakeFont(TEXT("Eczar-400.ttf"), TEXT("Eczar-400-ext.ttf"));
		Display = MakeFont(TEXT("RozhaOne-400.ttf"), TEXT("RozhaOne-400-ext.ttf"));
		const FSlateBrush* White = FCoreStyle::Get().GetBrush("WhiteBrush");
		const auto Ui = [this]() -> const FBhUi& { static const FBhUi Empty; return Owner.IsValid() ? Owner->Ui : Empty; };
		const auto Show = [](bool b) { return b ? EVisibility::HitTestInvisible : EVisibility::Collapsed; };
		const auto Text = [](TFunction<FString()> Get, const TSharedPtr<const FCompositeFont>& Font, float Size, FLinearColor Color, TFunction<float()> Alpha = nullptr, bool bWrap = true) {
			return SNew(STextBlock).Font(FSlateFontInfo(Font, Size)).Justification(ETextJustify::Center).AutoWrapText(bWrap)
				.Text_Lambda([Get]() { return FText::FromString(Get()); })
				.ColorAndOpacity_Lambda([Color, Alpha]() { FLinearColor C = Color; if (Alpha) C.A *= FMath::Clamp(Alpha(), 0.f, 1.f); return FSlateColor(C); })
				.ShadowOffset(FVector2D(1, 1)).ShadowColorAndOpacity(FLinearColor(0, 0, 0, 0.8f));
		};
		const auto Bar = [White](TFunction<float()> Frac, TFunction<float()> Width, TFunction<FLinearColor()> Fill) {
			return SNew(SBox).HeightOverride(13).WidthOverride_Lambda([Width]() { return FOptionalSize(Width()); })
				[ SNew(SProgressBar).Percent_Lambda([Frac]() { return TOptional<float>(FMath::Clamp(Frac(), 0.f, 1.f)); }).FillColorAndOpacity_Lambda([Fill]() { return FSlateColor(Fill()); }).FillImage(White).BorderPadding(FVector2D(0, 0)) ];
		};

		ChildSlot [ SNew(SOverlay)
			// bars
			+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(48, 36) [ SNew(SVerticalBox).Visibility_Lambda([=]() { return Show(Ui().bHud); })
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left) [ Bar([=]() { return Ui().Hp; }, [=]() { return Ui().MaxHp * 2.7f; }, []() { return FLinearColor(0.55f, 0.07f, 0.06f); }) ]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left).Padding(0, 7, 0, 0) [ Bar([=]() { return Ui().Stam; }, [=]() { return Ui().MaxStam * 2.1f; }, [=]() { return FMath::Lerp(FLinearColor(0.25f, 0.5f, 0.2f), FLinearColor(0.9f, 0.15f, 0.1f), FMath::Clamp(Ui().StamFlash, 0.f, 1.f)); }) ] ]
			+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(56, 44) [ SNew(SBox).Visibility_Lambda([=]() { return Show(Ui().bHud); })
				[ Text([=]() { return FString::Printf(TEXT("Tirtha  %d"), Ui().Soma); }, Display, 22, Gold, [=]() { return 1.f - 0.8f * Ui().SomaFlash; }, false) ] ]
			+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Bottom).Padding(56, 44) [ SNew(SBox).Visibility_Lambda([=]() { return Show(Ui().bHud); })
				[ Text([=]() { return FString::Printf(TEXT("Tejas  %d"), Ui().Tejas); }, Display, 22, Cream, nullptr, false) ] ]
			// boss
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(0, 0, 0, 150) [ SNew(SVerticalBox).Visibility_Lambda([=]() { return Show(Ui().bHud && Ui().bBoss); })
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Left) [ Text([=]() { return Ui().BossName; }, Display, 17, Cream) ]
				+ SVerticalBox::Slot().AutoHeight().Padding(0, 6, 0, 0) [ Bar([=]() { return Ui().BossHp; }, []() { return 760.f; }, []() { return FLinearColor(0.6f, 0.1f, 0.05f); }) ] ]
			// hint, prompt
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Top).Padding(0, 78, 0, 0) [ SNew(SBox).WidthOverride(900).Visibility_Lambda([=]() { return Show(Ui().bHud && Ui().HintA > 0); })
				[ Text([=]() { return Ui().Hint; }, Body, 17, Cream, [=]() { return Ui().HintA; }) ] ]
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(0, 0, 0, 96) [ SNew(SBox).Visibility_Lambda([=]() { return Show(Ui().bHud && !Ui().Prompt.IsEmpty()); })
				[ Text([=]() { return Ui().Prompt; }, Body, 19, Cream, nullptr, false) ] ]
			// area name, centre-screen message
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center).Padding(0, 0, 0, 120) [ SNew(SVerticalBox).Visibility_Lambda([=]() { return Show(Ui().bHud && Ui().AreaA > 0 && Ui().BigA <= 0); })
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().AreaKn; }, Display, 24, Gold, [=]() { return Ui().AreaA; }, false) ]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().AreaEn.ToUpper(); }, Display, 34, Cream, [=]() { return Ui().AreaA; }, false) ] ]
			+ SOverlay::Slot().HAlign(HAlign_Fill).VAlign(VAlign_Center) [ SNew(SBorder).BorderImage(White).BorderBackgroundColor_Lambda([=]() { return FSlateColor(FLinearColor(0, 0, 0, 0.55f * FMath::Clamp(Ui().BigA, 0.f, 1.f))); }).Padding(FMargin(0, 26))
				.Visibility_Lambda([=]() { return Show(Ui().bHud && Ui().BigA > 0); })
				[ SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().BigKn; }, Display, 26, Gold, [=]() { return Ui().BigA; }, false) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().BigEn.ToUpper(); }, Display, 46, Cream, [=]() { return Ui().BigA; }, false) ] ] ]
			// lock marker
			+ SOverlay::Slot() [ SNew(SCanvas)
				+ SCanvas::Slot().Size(FVector2D(12, 12)).HAlign(HAlign_Center).VAlign(VAlign_Center).Position(TAttribute<FVector2D>::CreateLambda([=]() { return Ui().LockPos; }))
				[ SNew(SImage).Image(White).ColorAndOpacity(FLinearColor(1.f, 0.85f, 0.5f, 0.9f)).Visibility_Lambda([=]() { return Show(Ui().bHud && Ui().bLock); }) ] ]
			// fade to black
			+ SOverlay::Slot() [ SNew(SImage).Image(White).ColorAndOpacity_Lambda([=]() { return FSlateColor(FLinearColor(0, 0, 0, FMath::Clamp(Ui().Fade, 0.f, 1.f))); }).Visibility(EVisibility::HitTestInvisible) ]
			// title, pause, end
			+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center) [ SNew(SBox).WidthOverride(980).Visibility_Lambda([=]() { return Show(Ui().bTitle || Ui().bPause || Ui().bEnd); })
				[ SNew(SVerticalBox)
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().bTitle ? Ui().TitleKn : Ui().bPause ? Ui().PauseKn : Ui().EndKn; }, Display, 44, Gold) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().bTitle ? Ui().TitleEn : Ui().bPause ? Ui().PauseEn.ToUpper() : Ui().EndEn.ToUpper(); }, Display, 64, Cream) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center) [ Text([=]() { return Ui().bTitle ? Ui().TitleSub : FString(); }, Body, 22, Cream) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 22, 0, 0) [ Text([=]() { return Ui().bTitle ? Ui().TitleLore : Ui().bEnd ? Ui().EndLore : FString(); }, Body, 17, Cream) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 18, 0, 0) [ Text([=]() { return Ui().bEnd ? Ui().EndStats : Ui().bTitle ? Ui().LevelLine : FString(); }, Display, 24, Gold, nullptr, false) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 6, 0, 0) [ Text([=]() { return Ui().bTitle ? Ui().LevelKeys : FString(); }, Body, 15, Cream, nullptr, false) ]
					+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(0, 26, 0, 0) [ Text([=]() { return Ui().StartLine; }, Body, 19, Cream) ] ] ]
			// status line for automated runs and load errors
			+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top).Padding(10, 6) [ SNew(STextBlock).Font(FSlateFontInfo(Body, 11)).ColorAndOpacity(FLinearColor(1, 1, 1, 0.7f)).Text_Lambda([=]() { return FText::FromString(Ui().Status); }) ]
		];
	}

private:
	TWeakObjectPtr<ABhController> Owner;
	TSharedPtr<const FCompositeFont> Body, Display;
};

// ============================ game mode, pawn ============================
ABhGameMode::ABhGameMode() { DefaultPawnClass = ABhPawn::StaticClass(); PlayerControllerClass = ABhController::StaticClass(); }

ABhPawn::ABhPawn() {
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	RootComponent = Camera;
	Camera->bUsePawnControlRotation = false;
	Camera->PostProcessBlendWeight = 1.f;
}

// ============================ controller ============================
bool ABhController::LoadData() {
	bh::Json L, C, S, T;
	if (!LoadJson(*FString::Printf(TEXT("l%d/level.json"), Level), L, LoadError) || !LoadJson(TEXT("combat.json"), C, LoadError) || !LoadJson(TEXT("sweeps.json"), S, LoadError) || !LoadJson(TEXT("text.json"), T, LoadError)) return false;
	Data = new bh::GameData();
	std::string Err;
	if (!Data->load(L, C, S, T, &Err)) { LoadError = Utf8(Err); return false; }
	return true;
}

UStaticMeshComponent* ABhController::AddMesh(UStaticMesh* Mesh, UMaterialInterface* Mat, bool bMovable) {
	UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(Scene);
	C->SetMobility(bMovable ? EComponentMobility::Movable : EComponentMobility::Static);
	C->SetStaticMesh(Mesh);
	if (Mat) C->SetMaterial(0, Mat);
	C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	C->SetupAttachment(Scene->GetRootComponent());
	C->RegisterComponent();
	return C;
}

UMaterialInstanceDynamic* ABhController::MakeMat(const FLinearColor& Color, const FLinearColor& Glow, float Rough) {
	UMaterialInstanceDynamic* M = UMaterialInstanceDynamic::Create(SolidMat, this);
	if (M) { M->SetVectorParameterValue(TEXT("Color"), Color); M->SetVectorParameterValue(TEXT("Glow"), Glow); M->SetScalarParameterValue(TEXT("Roughness"), Rough); Mats.Add(M); }
	return M;
}

void ABhController::BuildFigure(FBhFigure& F, const FString& Kind, float Scale) {
	bh::Json C; FString Ignore;
	LoadJson(TEXT("combat.json"), C, Ignore);
	const bh::Json& Look = Kind == TEXT("player") ? C["player"]["look"] : C["enemies"][TCHAR_TO_UTF8(*Kind)]["look"];
	F.Base = Hex(Look["cloth"].s(), FLinearColor(0.3f, 0.3f, 0.3f));
	const FLinearColor Skin = Hex(Look["skin"].s()), Steel = Hex(Look["steel"].s(), FLinearColor(0.6f, 0.6f, 0.65f));
	const std::string Weapon = Look["weapon"].s(), Shield = Look["shield"].s();
	F.bClaws = Weapon == "claws";
	F.bShield = Shield == "dhal" || Shield == "tall";
	F.Thick = (Weapon == "gada" ? 0.16f : Weapon == "cleaver" ? 0.14f : Weapon == "bow" ? 0.03f : Weapon == "trishula" ? 0.07f : 0.05f) * Scale;
	F.Skin = MakeMat(F.Base);
	F.HeadMat = MakeMat(Skin);
	UMaterialInstanceDynamic* Metal = MakeMat(Steel, FLinearColor::Black, 0.35f);
	F.Body = AddMesh(Cylinder, F.Skin, true);
	F.Head = AddMesh(Sphere, F.HeadMat, true);
	if (Kind == TEXT("trishira")) { F.Head2 = AddMesh(Sphere, F.HeadMat, true); F.Head3 = AddMesh(Sphere, F.HeadMat, true); }
	F.Weapon = AddMesh(Cube, Metal, true);
	F.ArmL = AddMesh(Cube, F.HeadMat, true);
	F.ArmR = AddMesh(Cube, F.HeadMat, true);
	F.Off = AddMesh(F.bShield ? Cylinder.Get() : Cube.Get(), F.bShield ? MakeMat(Hex(Look["gold"].s(), Gold), FLinearColor::Black, 0.5f) : Metal, true);
}

void ABhController::BuildScene() {
	UWorld* W = GetWorld();
	Scene = W->SpawnActor<AActor>();
	USceneComponent* Root = NewObject<USceneComponent>(Scene);
	Root->SetMobility(EComponentMobility::Static);
	Scene->SetRootComponent(Root);
	Root->RegisterComponent();

	SolidMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/BhMaterials/M_Solid.M_Solid"));
	Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube"));
	Cylinder = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	Sphere = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	if (!SolidMat || !Cube || !Cylinder || !Sphere) { LoadError = TEXT("Missing M_Solid or the engine's basic shapes: run unreal/build.ps1"); return; }

	// grey-box meshes, as listed by build_content.py
	bh::Json Assets, LevelJson; FString Err;
	if (LoadJson(TEXT("assets.json"), Assets, Err)) {
		const std::string LevelKey = std::to_string(Level);
		for (const bh::Json& P : Assets["levels"][LevelKey.c_str()].arr) {
			PartsExpected++;
			UStaticMesh* Mesh = LoadObject<UStaticMesh>(nullptr, *Utf8(P["asset"].s()));
			if (!Mesh) { UE_LOG(LogTemp, Error, TEXT("Bhasma: missing mesh %s"), *Utf8(P["asset"].s())); continue; }
			UStaticMeshComponent* C = AddMesh(Mesh, nullptr, false);
			C->SetCastShadow(P["kind"].s() != "backdrop");
			double Gamma = 0;
			if (FParse::Value(FCommandLine::Get(), TEXT("BhGamma="), Gamma) && C->GetMaterial(0)) { // look-dev only
				UMaterialInstanceDynamic* M = UMaterialInstanceDynamic::Create(C->GetMaterial(0), this);
				M->SetScalarParameterValue(TEXT("VertexGamma"), float(Gamma)); C->SetMaterial(0, M); Mats.Add(M);
			}
			PartsLoaded++;
		}
		if (PartsExpected == 0) LoadError = FString::Printf(TEXT("No meshes are imported for level %d: run unreal/build.ps1"), Level);
	} else LoadError = Err;
	LoadJson(*FString::Printf(TEXT("l%d/level.json"), Level), LevelJson, Err);

	// flat water: the sea to the west and, in level 2, the flooded fields near and far
	for (const char* Name : { "sea", "far", "water" }) {
		const bh::Json& S = LevelJson[Name];
		if (!S.has("w")) continue; // absent, or a disc (level 1's tank, which the grey-box leaves dry)
		// movable on purpose: a static component ignores SetWorldLocation once registered and would stay at the origin
		UStaticMeshComponent* Sea = AddMesh(Cube, MakeMat(FLinearColor(0.004f, 0.008f, 0.02f), FLinearColor::Black, 0.12f), true);
		Sea->SetWorldLocation(FVector(S["pos"][size_t(0)].n() * 100, S["pos"][size_t(2)].n() * 100, S["pos"][size_t(1)].n() * 100 - 5));
		Sea->SetWorldScale3D(FVector(S["w"].n(1200), S["d"].n(1600), 0.1));
		Sea->SetCastShadow(false);
	}

	// moon, sky and fog (look values can be overridden on the command line while tuning)
	// Level 2 is open fields and a bare summit under the whole sky, where level 1's values read as day;
	// level 1 is mostly under trees and inside walls. Both were set by eye.
	double MoonLux = Level == 2 ? 1.0 : 3.0, SkyK = Level == 2 ? 1.2 : 3.0, Fog = 0.012, Rayleigh = 0.15;
	FParse::Value(FCommandLine::Get(), TEXT("BhMoon="), MoonLux); FParse::Value(FCommandLine::Get(), TEXT("BhSky="), SkyK); FParse::Value(FCommandLine::Get(), TEXT("BhRayleigh="), Rayleigh);
	FParse::Value(FCommandLine::Get(), TEXT("BhFog="), Fog); FParse::Value(FCommandLine::Get(), TEXT("BhFire="), FireScale);
	const bh::Json& MD = LevelJson["moonDir"];
	const FVector ToMoon(MD[size_t(0)].n(), MD[size_t(2)].n(), MD[size_t(1)].n());
	UDirectionalLightComponent* Moon = NewObject<UDirectionalLightComponent>(Scene);
	Moon->SetMobility(EComponentMobility::Movable);
	Moon->SetupAttachment(Root); Moon->RegisterComponent();
	Moon->SetWorldRotation((-ToMoon).Rotation());
	Moon->SetIntensity(MoonLux); Moon->SetLightColor(FLinearColor(0.60f, 0.71f, 1.0f));
	USkyAtmosphereComponent* Atmos = NewObject<USkyAtmosphereComponent>(Scene);
	Atmos->SetupAttachment(Root); Atmos->RegisterComponent();
	Atmos->SetRayleighScatteringScale(float(0.0331 * Rayleigh)); // less scattering: a night sky instead of a dim day
	USkyLightComponent* Sky = NewObject<USkyLightComponent>(Scene);
	Sky->SetMobility(EComponentMobility::Movable);
	Sky->bRealTimeCapture = true;
	Sky->SetupAttachment(Root); Sky->RegisterComponent();
	Sky->SetIntensity(SkyK);
	UExponentialHeightFogComponent* FogC = NewObject<UExponentialHeightFogComponent>(Scene);
	FogC->SetupAttachment(Root); FogC->RegisterComponent();
	FogC->SetWorldLocation(FVector(0, 0, -900));
	FogC->SetFogDensity(Fog); FogC->SetFogHeightFalloff(0.05f);
	FogC->SetFogInscatteringColor(FLinearColor(0.02f, 0.045f, 0.075f));
	FogC->SetVolumetricFog(true);

	// every light of the web game, switched by the simulation
	const bh::Level& Lv = Sim->level;
	for (const bh::LightSrc& L : Lv.lights) {
		UPointLightComponent* P = NewObject<UPointLightComponent>(Scene);
		P->SetMobility(EComponentMobility::Movable);
		P->SetupAttachment(Root); P->RegisterComponent();
		P->SetWorldLocation(ToUE(L.pos));
		P->SetIntensityUnits(ELightUnits::Candelas);
		P->SetLightColor(Hex(L.color, FLinearColor(1.f, 0.54f, 0.24f)));
		P->SetAttenuationRadius(L.dist * 100.f);
		P->SetSourceRadius(12.f);
		P->SetCastShadows(L.cast);
		P->SetIntensity(0);
		Lights.Add(P); LightBase.Add(float(L.intensity));
	}
	for (const bh::Fire& F : Lv.fires) {
		UStaticMeshComponent* G = AddMesh(Sphere, MakeMat(FLinearColor(0.02f, 0.01f, 0.005f), FLinearColor(40.f, 11.f, 2.f)), true);
		const float R = FMath::Max(0.08f, float(F.size) * 0.32f);
		G->SetWorldLocation(ToUE(F.pos) + FVector(0, 0, R * 60));
		G->SetWorldScale3D(FVector(R, R, R * 1.5f));
		G->SetCastShadow(false);
		FireGlows.Add(G);
	}
	for (const bh::Pickup& K : Lv.pickups) {
		UStaticMeshComponent* M = AddMesh(Sphere, MakeMat(FLinearColor(0.7f, 0.5f, 0.15f), FLinearColor(3.f, 2.2f, 0.8f), 0.4f), true);
		M->SetWorldLocation(ToUE(K.pos) + FVector(0, 0, 22)); M->SetWorldScale3D(FVector(0.3f));
		PickupMeshes.Add(M);
	}
	for (const bh::Box& B : Lv.boxes) if (B.dyn) { // the smoke gate that shuts the sanctum during the boss fight
		GateMesh = AddMesh(Cube, MakeMat(FLinearColor(0.02f, 0.02f, 0.03f), FLinearColor(0.05f, 0.05f, 0.07f)), true);
		GateMesh->SetWorldLocation(FVector((B.x0 + B.x1) * 50, (B.z0 + B.z1) * 50, (Lv.arenaY + 2.3) * 100));
		GateMesh->SetWorldScale3D(FVector(B.x1 - B.x0, B.z1 - B.z0, 4.6));
	}
	StainMesh = AddMesh(Sphere, MakeMat(FLinearColor(0.8f, 0.6f, 0.2f), FLinearColor(8.f, 5.f, 1.5f)), true);
	StainMesh->SetWorldScale3D(FVector(0.35f));
	WaveMesh = AddMesh(Cube, MakeMat(FLinearColor(0.1f, 0.02f, 0.f), FLinearColor(60.f, 14.f, 2.f)), true);
	WaveMesh->SetCastShadow(false);
	WaveLight = NewObject<UPointLightComponent>(Scene);
	WaveLight->SetMobility(EComponentMobility::Movable); WaveLight->SetupAttachment(Root); WaveLight->RegisterComponent();
	WaveLight->SetIntensityUnits(ELightUnits::Candelas); WaveLight->SetLightColor(FLinearColor(1.f, 0.42f, 0.13f)); WaveLight->SetAttenuationRadius(1600);
	for (int32 i = 0; i < 12; i++) { UStaticMeshComponent* A = AddMesh(Cube, MakeMat(FLinearColor(0.15f, 0.09f, 0.05f), FLinearColor(1.5f, 0.5f, 0.1f)), true); A->SetVisibility(false); ArrowMeshes.Add(A); }
	// bolts from the sky: a pale disc where one will land, then a column of light
	for (int32 i = 0; i < 4; i++) { UStaticMeshComponent* M = AddMesh(Cylinder, MakeMat(FLinearColor(0.02f, 0.04f, 0.1f), FLinearColor(3.f, 6.f, 16.f)), true); M->SetVisibility(false); M->SetCastShadow(false); BoltMarks.Add(M); }
	StrikeMesh = AddMesh(Cube, MakeMat(FLinearColor(0.1f, 0.15f, 0.3f), FLinearColor(60.f, 90.f, 180.f)), true);
	StrikeMesh->SetVisibility(false); StrikeMesh->SetCastShadow(false);
	StrikeLight = NewObject<UPointLightComponent>(Scene);
	StrikeLight->SetMobility(EComponentMobility::Movable); StrikeLight->SetupAttachment(Root); StrikeLight->RegisterComponent();
	StrikeLight->SetIntensityUnits(ELightUnits::Candelas); StrikeLight->SetLightColor(FLinearColor(0.66f, 0.82f, 1.f)); StrikeLight->SetAttenuationRadius(4000); StrikeLight->SetIntensity(0);
	for (int32 i = 0; i < 6; i++) { UStaticMeshComponent* R = AddMesh(Cylinder, MakeMat(FLinearColor(0.1f, 0.03f, 0.f), FLinearColor(25.f, 9.f, 2.f)), true); R->SetVisibility(false); R->SetCastShadow(false); RingMeshes.Add(R); RingAge.Add(9.f); RingRadius.Add(1.f); }

	// figures: the player, then every enemy
	Figures.SetNum(1 + int32(Sim->enemies.size()));
	BuildFigure(Figures[0], TEXT("player"), 1.f);
	for (size_t i = 0; i < Sim->enemies.size(); i++) BuildFigure(Figures[int32(i) + 1], Utf8(Sim->enemies[i]->kind), float(Sim->enemies[i]->def.scale));
}

void ABhController::BeginPlay() {
	Super::BeginPlay();
	const TCHAR* Cmd = FCommandLine::Get();
	FParse::Value(Cmd, TEXT("BhasmaBot="), BotSkill);
	FParse::Value(Cmd, TEXT("BhasmaReport="), ReportName);
	FParse::Value(Cmd, TEXT("BhasmaSpeed="), Speed);
	FParse::Value(Cmd, TEXT("BhasmaMaxSeconds="), MaxSeconds);
	FParse::Value(Cmd, TEXT("BhasmaShotAt="), ShotAt);
	FParse::Value(Cmd, TEXT("BhasmaExitAt="), ExitAt);
	FString From; FParse::Value(Cmd, TEXT("BhasmaFrom="), From); bFromWell = !From.IsEmpty(); // -BhasmaFrom=well: start at the level's last fire
	int32 Seed = 20261119; FParse::Value(Cmd, TEXT("BhasmaSeed="), Seed);
	Speed = FMath::Clamp(Speed, 1, 64);
	// which level: the one the last map load asked for, else -BhasmaLevel=, else the first
	FParse::Value(Cmd, TEXT("BhasmaLevel="), Level);
	const bool bGo = GNextLevel != 0 && GNextGo;
	if (GNextLevel != 0) Level = GNextLevel;
	GNextLevel = 0; GNextGo = false;
	if (!FPaths::FileExists(ContentFile(*FString::Printf(TEXT("l%d/level.json"), Level)))) Level = 1; // an unknown level is the first, as in the web game
	Chosen = Level;
	bDemo = FParse::Param(Cmd, TEXT("BhasmaDemo"));

	if (UGameUserSettings* G = UGameUserSettings::GetGameUserSettings()) { G->SetFrameRateLimit(60); G->ApplyNonResolutionSettings(); }
	if (ULocalPlayer* LP = GetLocalPlayer()) LP->AspectRatioAxisConstraint = AspectRatio_MaintainXFOV;
	SetInputMode(FInputModeGameOnly()); bShowMouseCursor = false;

	if (LoadData()) {
		Sim = new bh::World(*Data, uint32(Seed));
		BuildScene();
		if (!BotSkill.IsEmpty()) { Bot = new bh::Bot(*Sim, std::string(TCHAR_TO_UTF8(*BotSkill)), uint32(Seed) * 31u + 7u); Bot->fromWell = bFromWell; if (bDemo) Bot->titleHold = 3; } // a demo lets the title be seen
		if (bGo) Sim->input.press(bh::A_confirm); // arriving from the start menu or from the level before: no title
		if (FParse::Param(Cmd, TEXT("BhasmaSkip"))) { // straight into play, as the web game's ?skip
			Sim->input.press(bh::A_confirm);
			for (int32 i = 0; i < 240; i++) Sim->step(StepDt);
			double TpX = 0, TpZ = 0;
			if (FParse::Value(Cmd, TEXT("BhasmaTpX="), TpX) && FParse::Value(Cmd, TEXT("BhasmaTpZ="), TpZ)) Sim->tp(TpX, TpZ, bh::kPi);
		}
		Ui.TitleKn = Utf8(Data->titleText.kn); Ui.TitleEn = Utf8(Data->titleText.en);
		Ui.PauseKn = Utf8(Data->pauseText.kn); Ui.PauseEn = Utf8(Data->pauseText.en); Ui.EndKn = Utf8(Data->endText.kn); Ui.EndEn = Utf8(Data->endText.en); Ui.EndLore = Utf8(Data->endLore);
	}
	if (!LoadError.IsEmpty()) { UE_LOG(LogTemp, Error, TEXT("Bhasma: %s"), *LoadError); Ui.Status = LoadError; }

	Hud = SNew(SBhHud).Owner(this);
	if (GEngine && GEngine->GameViewport) { GEngine->GameViewport->AddViewportWidgetContent(Hud.ToSharedRef(), 1); Hud->SetVisibility(EVisibility::HitTestInvisible); }
	FParse::Value(Cmd, TEXT("BhEV="), Exposure);
	GAreScreenMessagesEnabled = false;
	if (!Sim && !ReportName.IsEmpty()) Finish(true);
}

void ABhController::EndPlay(const EEndPlayReason::Type Reason) {
	if (Hud.IsValid() && GEngine && GEngine->GameViewport) GEngine->GameViewport->RemoveViewportWidgetContent(Hud.ToSharedRef());
	Hud.Reset();
	delete Bot; Bot = nullptr;
	delete Sim; Sim = nullptr;
	delete Data; Data = nullptr;
	Super::EndPlay(Reason);
}

// Keyboard, mouse and gamepad into the simulation's input, with the web game's bindings and stick curves (src/input.js).
void ABhController::GatherInput(float Delta, double& PadLookX, double& PadLookY, double& MouseLookX, double& MouseLookY) {
	bh::Input& In = Sim->input;
	double mx = 0, my = 0; bool Sprint = false, Block = false;
	const auto Down = [this](const FKey& K) { return IsInputKeyDown(K); };
	const auto Hit = [this](const FKey& K) { const bool b = WasInputKeyJustPressed(K); if (b) bPad = false; return b; };
	const auto PadHit = [this](const FKey& K) { const bool b = WasInputKeyJustPressed(K); if (b) bPad = true; return b; };
	if (Down(EKeys::W) || Down(EKeys::Up)) my += 1;
	if (Down(EKeys::S) || Down(EKeys::Down)) my -= 1;
	if (Down(EKeys::D) || Down(EKeys::Right)) mx += 1;
	if (Down(EKeys::A) || Down(EKeys::Left)) mx -= 1;
	const double kl = FMath::Sqrt(mx * mx + my * my);
	if (kl > 1) { mx /= kl; my /= kl; }
	if (kl > 0) bPad = false;
	if (Down(EKeys::LeftControl) || Down(EKeys::LeftAlt)) { mx *= 0.45; my *= 0.45; }
	Sprint = Down(EKeys::LeftShift) || Down(EKeys::RightShift);
	Block = Down(EKeys::RightMouseButton) || Down(EKeys::C);
	// the mouse axes report this frame's movement; Unreal's Y is positive upward
	MouseLookX = GetInputAnalogKeyState(EKeys::MouseX) * 0.0024; MouseLookY = -GetInputAnalogKeyState(EKeys::MouseY) * 0.0024;
	if (Hit(EKeys::LeftMouseButton) || Hit(EKeys::J)) In.press(bh::A_light);
	if (Hit(EKeys::F) || Hit(EKeys::K)) In.press(bh::A_heavy);
	if (Hit(EKeys::SpaceBar)) In.press(bh::A_dodge);
	if (Hit(EKeys::R)) In.press(bh::A_heal);
	if (Hit(EKeys::Q) || Hit(EKeys::Tab) || Hit(EKeys::MiddleMouseButton)) In.press(bh::A_lock);
	if (Hit(EKeys::E)) In.press(bh::A_interact);
	if (Hit(EKeys::T)) In.press(bh::A_offer);
	if (Hit(EKeys::Escape) || Hit(EKeys::P)) In.press(bh::A_pause);
	if (Hit(EKeys::Enter)) In.press(bh::A_confirm);
	if (Hit(EKeys::Z)) In.press(bh::A_targetLeft);
	if (Hit(EKeys::X)) In.press(bh::A_targetRight);

	// gamepad (Unreal's stick Y is positive upward)
	const double Dead = 0.2;
	const double lx = GetInputAnalogKeyState(EKeys::Gamepad_LeftX), ly = -GetInputAnalogKeyState(EKeys::Gamepad_LeftY);
	const double rx = GetInputAnalogKeyState(EKeys::Gamepad_RightX), ry = -GetInputAnalogKeyState(EKeys::Gamepad_RightY);
	const double lm = FMath::Sqrt(lx * lx + ly * ly);
	if (lm > Dead) { const double s = FMath::Min(1.0, (lm - Dead) / (0.92 - Dead)) / lm; mx = lx * s; my = -ly * s; bPad = true; }
	PadLookX = 0; PadLookY = 0;
	const double rm = FMath::Sqrt(rx * rx + ry * ry);
	if (rm > Dead) {
		const double k = FMath::Min(1.0, (rm - Dead) / (1 - Dead)), curve = k * k * 0.75 + k * 0.25;
		PadLookX = (rx / rm) * curve * 2.9 * StepDt; PadLookY = (ry / rm) * curve * 1.7 * StepDt; bPad = true;
	}
	if (FMath::Abs(rx) > 0.75) { if (!bStickFlick) { In.press(rx > 0 ? bh::A_targetRight : bh::A_targetLeft); bStickFlick = true; } }
	else if (FMath::Abs(rx) < 0.4) bStickFlick = false;
	// B: a tap rolls (on release), a hold sprints
	const bool BDown = Down(EKeys::Gamepad_FaceButton_Right);
	if (BDown) { BHeld += Delta; if (BHeld > 0.24) Sprint = true; bPad = true; }
	else { if (bBWasDown && BHeld <= 0.24) In.press(bh::A_dodge); BHeld = 0; }
	bBWasDown = BDown;
	if (Down(EKeys::Gamepad_LeftShoulder)) Block = true;
	if (PadHit(EKeys::Gamepad_RightShoulder)) In.press(bh::A_light);
	if (PadHit(EKeys::Gamepad_RightTrigger)) In.press(bh::A_heavy);
	if (PadHit(EKeys::Gamepad_FaceButton_Left)) In.press(bh::A_heal);
	if (PadHit(EKeys::Gamepad_RightThumbstick)) In.press(bh::A_lock);
	if (PadHit(EKeys::Gamepad_FaceButton_Bottom)) { In.press(bh::A_interact); In.press(bh::A_confirm); }
	if (PadHit(EKeys::Gamepad_FaceButton_Top)) In.press(bh::A_offer);
	if (PadHit(EKeys::Gamepad_Special_Right)) In.press(bh::A_pause);
	if (PadHit(EKeys::Gamepad_DPad_Left)) In.press(bh::A_targetLeft);
	if (PadHit(EKeys::Gamepad_DPad_Right)) In.press(bh::A_targetRight);

	In.moveX = mx; In.moveY = my; In.sprint = Sprint; In.block = Block;
}

// The start menu: left and right choose a level; confirming one that is not loaded loads it.
// It works on the input GatherInput has just mapped, as main.js does on the title, and takes every press out
// of the simulation's input so that each is acted on once: here.
void ABhController::PickLevel() {
	bh::Input& In = Sim->input;
	if (bStartQueued) return; // this level was confirmed; the next simulation step starts it
	const unsigned Pressed = In.pressed; In.pressed = 0;
	const int32 Dir = (Pressed & bh::A_targetRight) || (In.moveX > 0.6 && !bSelHeld) ? 1 : (Pressed & bh::A_targetLeft) || (In.moveX < -0.6 && !bSelHeld) ? -1 : 0;
	bSelHeld = FMath::Abs(In.moveX) > 0.4;
	const std::vector<bh::LevelName>& Ls = Data->levels;
	int32 At = 0;
	for (int32 i = 0; i < int32(Ls.size()); i++) if (Ls[size_t(i)].id == Chosen) At = i;
	if (Dir != 0 && !Ls.empty()) Chosen = Ls[size_t(FMath::Clamp(At + Dir, 0, int32(Ls.size()) - 1))].id;
	if (Pressed & (bh::A_confirm | bh::A_interact | bh::A_light | bh::A_pause)) {
		if (Chosen == Level) { In.press(bh::A_confirm); bStartQueued = true; }
		else Travel(Chosen, true);
	}
}

void ABhController::Travel(int32 ToLevel, bool bGo) {
	if (bTravelling) return;
	bTravelling = true; GNextLevel = ToLevel; GNextGo = bGo;
	Ui.Fade = 1.f;
	UGameplayStatics::OpenLevel(this, FName(TEXT("/Engine/Maps/Entry")));
}

void ABhController::HandleEvents() {
	for (const bh::GameEvent& E : Sim->events) {
		if (E.type == bh::GameEvent::DeniedStamina) Ui.StamFlash = 1.f;
		else if (E.type == bh::GameEvent::Strike) {
			StrikeAge = 0;
			StrikeMesh->SetWorldLocation(ToUE(E.pos) + FVector(0, 0, 900)); StrikeMesh->SetWorldScale3D(FVector(0.3f, 0.3f, 18.f));
			StrikeLight->SetWorldLocation(ToUE(E.pos) + FVector(0, 0, 250));
			int32 Best = 0; for (int32 i = 1; i < RingAge.Num(); i++) if (RingAge[i] > RingAge[Best]) Best = i;
			RingAge[Best] = 0; RingRadius[Best] = float(E.a);
			RingMeshes[Best]->SetWorldLocation(ToUE(E.pos) + FVector(0, 0, 4));
		}
		else if (E.type == bh::GameEvent::DeniedSoma) Ui.SomaFlash = 1.f;
		else if (E.type == bh::GameEvent::Rumble && !Bot) PlayDynamicForceFeedback(float(FMath::Max(E.a, E.b)), float(E.c / 1000.0), true, true, true, true);
		else if (E.type == bh::GameEvent::Ring) {
			int32 Best = 0; for (int32 i = 1; i < RingAge.Num(); i++) if (RingAge[i] > RingAge[Best]) Best = i;
			RingAge[Best] = 0; RingRadius[Best] = float(E.a);
			RingMeshes[Best]->SetWorldLocation(ToUE(E.pos) + FVector(0, 0, 4));
		}
	}
}

void ABhController::UpdateFigure(FBhFigure& F, const bh::V3* Rig, const bh::V3& Feet, bool bVisible, float Flash, float Glow, float Shrink) {
	for (UStaticMeshComponent* C : { F.Body, F.Head, F.Weapon, F.ArmL, F.ArmR, F.Off, F.Head2, F.Head3 }) if (C) C->SetVisibility(bVisible);
	if (!bVisible) return;
	const bh::V3 Chest = Rig[bh::TP_chest], Head = Rig[bh::TP_head];
	const double R = FMath::Max(0.1, (Head - Chest).len() * 0.62) * Shrink; // torso radius from the rig's own proportions
	// body: a cylinder from the feet to the chest, so rolls, kneeling and falling all read
	const FVector P0 = ToUE(bh::V3(Feet.x, Feet.y + 0.05, Feet.z)), P1 = ToUE(Chest), D = P1 - P0;
	F.Body->SetWorldLocationAndRotation((P0 + P1) * 0.5, FRotationMatrix::MakeFromZ(D.GetSafeNormal(1e-4, FVector::UpVector)).Rotator());
	F.Body->SetWorldScale3D(FVector(R * 2.0, R * 2.0, FMath::Max(D.Size(), 5.0) / 100.0));
	F.Head->SetWorldLocation(ToUE(Head)); F.Head->SetWorldScale3D(FVector(R * 1.4));
	if (F.Head2 && F.Head3) { // two more heads, one at each shoulder
		FVector Side = ToUE(Rig[bh::TP_handR]) - ToUE(Rig[bh::TP_handL]); Side.Z = 0;
		Side = Side.GetSafeNormal(1e-4, FVector::RightVector) * (R * 125.0);
		F.Head2->SetWorldLocation(ToUE(Head) + Side - FVector(0, 0, R * 25.0)); F.Head2->SetWorldScale3D(FVector(R * 1.15));
		F.Head3->SetWorldLocation(ToUE(Head) - Side - FVector(0, 0, R * 25.0)); F.Head3->SetWorldScale3D(FVector(R * 1.15));
	}
	Segment(F.Weapon, Rig[bh::TP_wBase], Rig[bh::TP_wTip], F.bClaws ? 0.03f : F.Thick, F.bClaws ? 0.03f : F.Thick * 0.4f);
	Segment(F.ArmR, Chest, Rig[bh::TP_handR], float(R * 0.5));
	Segment(F.ArmL, Chest, Rig[bh::TP_handL], float(R * 0.5));
	if (F.bShield) {
		const FVector Fwd = (ToUE(Rig[bh::TP_handL]) - ToUE(Chest)).GetSafeNormal(1e-4, FVector::ForwardVector);
		F.Off->SetWorldLocationAndRotation(ToUE(Rig[bh::TP_handL]), FRotationMatrix::MakeFromZ(Fwd).Rotator());
		F.Off->SetWorldScale3D(FVector(R * 2.8, R * 2.8, 0.04));
	} else Segment(F.Off, Rig[bh::TP_handL], Rig[bh::TP_lTip], F.bClaws ? 0.04f : 0.03f);
	F.Skin->SetVectorParameterValue(TEXT("Color"), FMath::Lerp(F.Base, FLinearColor::White, FMath::Clamp(Flash, 0.f, 1.f)));
	F.HeadMat->SetVectorParameterValue(TEXT("Glow"), FLinearColor(1.f, 0.35f, 0.08f) * (FMath::Max(0.f, Glow - 0.8f) * 9.f)); // the wind-up telegraph
}

FString ABhController::Clean(const std::string& Text) const {
	FString S = Utf8(Text);
	static const TCHAR* const Names[] = { TEXT("light"), TEXT("heavy"), TEXT("block"), TEXT("dodge"), TEXT("sprint"), TEXT("heal"), TEXT("interact"), TEXT("lock"), TEXT("offer"), TEXT("move"), TEXT("look"), TEXT("pause") };
	static const TCHAR* const PadGlyph[] = { TEXT("[RB]"), TEXT("[RT]"), TEXT("[LB]"), TEXT("[B]"), TEXT("hold [B]"), TEXT("[X]"), TEXT("[A]"), TEXT("[R3]"), TEXT("[Y]"), TEXT("[LS]"), TEXT("[RS]"), TEXT("[Menu]") };
	static const TCHAR* const KeyGlyph[] = { TEXT("[LMB]"), TEXT("[F]"), TEXT("[RMB]"), TEXT("[Space]"), TEXT("hold [Shift]"), TEXT("[R]"), TEXT("[E]"), TEXT("[Q]"), TEXT("[T]"), TEXT("[WASD]"), TEXT("[Mouse]"), TEXT("[Esc]") };
	for (int32 i = 0; i < UE_ARRAY_COUNT(Names); i++) S.ReplaceInline(*FString::Printf(TEXT("{%s}"), Names[i]), bPad ? PadGlyph[i] : KeyGlyph[i]);
	S.ReplaceInline(TEXT("<br>"), TEXT("\n")); S.ReplaceInline(TEXT("&nbsp;"), TEXT(" "));
	FString Out; bool bTag = false;
	for (const TCHAR Ch : S) { if (Ch == TEXT('<')) bTag = true; else if (Ch == TEXT('>')) bTag = false; else if (!bTag) Out.AppendChar(Ch); }
	return Out;
}

void ABhController::UpdateUi() {
	const bh::World& W = *Sim; const bh::Player& P = W.player; const bh::Hud& H = W.hud;
	Ui.bTitle = W.state == bh::WState::Title; Ui.bPause = W.state == bh::WState::Pause; Ui.bEnd = W.state == bh::WState::End; Ui.bHud = H.visible;
	Ui.Hp = float(P.hp / P.maxHp); Ui.MaxHp = float(P.maxHp); Ui.Stam = float(P.stam / P.maxStam); Ui.MaxStam = float(P.maxStam);
	Ui.Soma = P.soma; Ui.Tejas = int32(P.tejas);
	Ui.Prompt = Clean(H.prompt); Ui.Hint = Clean(H.hint); Ui.HintA = float(H.hintT * 2);
	Ui.AreaKn = Utf8(H.areaKn); Ui.AreaEn = Utf8(H.areaEn); Ui.AreaA = float(H.areaT);
	Ui.BigKn = Utf8(H.bigKn); Ui.BigEn = Utf8(H.bigEn); Ui.BigA = float(H.bigT);
	Ui.bBoss = H.bossOn; Ui.BossName = Utf8(H.bossName); Ui.BossHp = float(H.bossHp);
	Ui.Fade = float(W.fade);
	const TCHAR* Ok = bPad ? TEXT("[A]") : TEXT("[Enter]");
	Ui.StartLine.Reset(); Ui.LevelLine.Reset(); Ui.LevelKeys.Reset();
	if (Ui.bTitle) {
		Ui.StartLine = FString::Printf(TEXT("Press %s to rise"), Ok);
		// the start menu: every level, the chosen one in brackets, and that level's name and lore above
		for (const bh::LevelName& L : Data->levels) {
			const FString One = Utf8(L.num) + TEXT("  ") + Utf8(L.kn);
			Ui.LevelLine += (Ui.LevelLine.IsEmpty() ? TEXT("") : TEXT("          ")) + (L.id == Chosen ? TEXT("[ ") + One + TEXT(" ]") : One);
			if (L.id == Chosen) { Ui.TitleSub = Utf8(L.name); Ui.TitleLore = Clean(L.lore); }
		}
		if (Data->levels.size() > 1) Ui.LevelKeys = bPad ? TEXT("D-pad left and right to choose a level") : TEXT("[A] and [D] to choose a level");
	} else if (Ui.bPause) Ui.StartLine = bPad ? TEXT("Press [Menu] to return") : TEXT("Press [Esc] to return");
	else if (Ui.bEnd) {
		FString Next;
		for (const bh::LevelName& L : Data->levels) if (L.id == Data->nextLevel) Next = Utf8(L.name);
		Ui.StartLine = Next.IsEmpty() ? FString::Printf(TEXT("Thank you for playing. Press %s to keep wandering."), Ok) : FString::Printf(TEXT("Press %s to go on to %s."), Ok, *Next);
	}
	if (bTravelling) Ui.Fade = 1.f;
	Ui.EndStats.Reset();
	for (const auto& S : H.endStats) Ui.EndStats += FString::Printf(TEXT("%s%s  %s"), Ui.EndStats.IsEmpty() ? TEXT("") : TEXT("      "), *Utf8(S.second), *Utf8(S.first));
	Ui.bLock = false;
	if (W.lock) {
		FVector2D Px;
		if (ProjectWorldLocationToScreen(ToUE(W.lock->rig[bh::TP_chest]), Px)) {
			const float Scale = Hud.IsValid() ? Hud->GetTickSpaceGeometry().Scale : 1.f;
			Ui.LockPos = Px / FMath::Max(Scale, 0.01f); Ui.bLock = true;
		}
	}
	if (Bot && bDemo) Ui.Status = FString::Printf(TEXT("Demo \u00B7 the bot is playing (%s)"), *BotSkill);
	else if (Bot) Ui.Status = FString::Printf(TEXT("level %d   bot %s x%d   %.0f s   deaths %d   kills %d"), Level, *BotSkill, Speed, SimSeconds, Bot->deaths, W.kills);
}

void ABhController::UpdateView(float Delta) {
	bh::World& W = *Sim; const bh::Level& Lv = W.level;
	// camera
	if (ABhPawn* P = Cast<ABhPawn>(GetPawn())) {
		const FVector Eye = ToUE(W.cam.eye), Look = ToUE(W.cam.look);
		FRotator R = (Look - Eye).Rotation(); R.Roll = float(FMath::RadiansToDegrees(W.cam.roll));
		P->SetActorLocationAndRotation(Eye, R);
		SetControlRotation(R);
		int32 SX = 16, SY = 9; GetViewportSize(SX, SY);
		const double Aspect = SY > 0 ? double(SX) / SY : 16.0 / 9.0;
		P->Camera->SetFieldOfView(float(FMath::RadiansToDegrees(2.0 * FMath::Atan(FMath::Tan(FMath::DegreesToRadians(W.cam.outFov) * 0.5) * Aspect))));
		FPostProcessSettings& PP = P->Camera->PostProcessSettings;
		// one fixed exposure: night and firelight should not be evened out
		PP.bOverride_AutoExposureMinBrightness = true; PP.AutoExposureMinBrightness = float(Exposure);
		PP.bOverride_AutoExposureMaxBrightness = true; PP.AutoExposureMaxBrightness = float(Exposure);
		PP.bOverride_MotionBlurAmount = true; PP.MotionBlurAmount = 0;
		PP.bOverride_ColorSaturation = true;
		const float Sat = 1.f - float(W.desat) * 0.85f;
		PP.ColorSaturation = FVector4(Sat, Sat, Sat, 1.f);
	}
	Ui.StamFlash = FMath::Max(0.f, Ui.StamFlash - Delta * 2.5f); Ui.SomaFlash = FMath::Max(0.f, Ui.SomaFlash - Delta * 2.5f);
	// lights and fire glows
	FlickerT += Delta;
	for (int32 i = 0; i < Lights.Num(); i++) {
		const bool On = Lv.lights[size_t(i)].on;
		const float Flick = 0.86f + 0.14f * float(bh::noise2(FlickerT * 7.0 + i * 3.7, i * 1.3));
		Lights[i]->SetIntensity(On ? LightBase[i] * float(FireScale) * Flick : 0.f);
	}
	for (int32 i = 0; i < FireGlows.Num(); i++) FireGlows[i]->SetVisibility(Lv.fires[size_t(i)].on);
	for (int32 i = 0; i < PickupMeshes.Num(); i++) PickupMeshes[i]->SetVisibility(!Lv.pickups[size_t(i)].taken);
	if (GateMesh) GateMesh->SetVisibility(Lv.gateOn);
	StainMesh->SetVisibility(W.stain.on);
	if (W.stain.on) StainMesh->SetWorldLocation(ToUE(W.stain.pos) + FVector(0, 0, 30));
	// projectiles
	int32 Arrow = 0, Mark = 0; bool bWave = false;
	for (const bh::Projectile& Pr : W.proj.list) {
		if (Pr.bolt) { // the mark tightens as the strike nears
			if (Mark < BoltMarks.Num()) {
				const float R = float(Pr.r * (0.55 + 0.45 * FMath::Min(1.0, Pr.life / 0.6))) * 2.f;
				BoltMarks[Mark]->SetVisibility(true);
				BoltMarks[Mark]->SetWorldLocation(ToUE(Pr.pos) + FVector(0, 0, 5)); BoltMarks[Mark]->SetWorldScale3D(FVector(R, R, 0.02f));
				Mark++;
			}
		} else if (Pr.wave) {
			bWave = true;
			const bh::V3 Side(-Pr.dir.z, 0, Pr.dir.x);
			Segment(WaveMesh, Pr.pos + Side * -1.7 + bh::V3(0, 0.5, 0), Pr.pos + Side * 1.7 + bh::V3(0, 0.5, 0), 0.5f, 1.0f);
			WaveLight->SetWorldLocation(ToUE(Pr.pos) + FVector(0, 0, 100));
		} else if (Arrow < ArrowMeshes.Num()) {
			ArrowMeshes[Arrow]->SetVisibility(true);
			Segment(ArrowMeshes[Arrow], Pr.pos - Pr.vel.normalized() * 0.85, Pr.pos, 0.025f);
			Arrow++;
		}
	}
	for (int32 i = Arrow; i < ArrowMeshes.Num(); i++) ArrowMeshes[i]->SetVisibility(false);
	for (int32 i = Mark; i < BoltMarks.Num(); i++) BoltMarks[i]->SetVisibility(false);
	StrikeAge += Delta;
	StrikeMesh->SetVisibility(StrikeAge < 0.22f);
	StrikeLight->SetIntensity(StrikeAge < 0.22f ? 150.f * float(FireScale) * (1.f - StrikeAge / 0.22f) : 0.f);
	WaveMesh->SetVisibility(bWave); WaveLight->SetIntensity(bWave ? 50.f * float(FireScale) : 0.f);
	// area-attack rings
	for (int32 i = 0; i < RingMeshes.Num(); i++) {
		RingAge[i] += Delta;
		const bool On = RingAge[i] < 0.35f;
		RingMeshes[i]->SetVisibility(On);
		if (On) { const float R = RingRadius[i] * FMath::Clamp(RingAge[i] / 0.2f, 0.15f, 1.f) * 2.f; RingMeshes[i]->SetWorldScale3D(FVector(R, R, 0.02f)); }
	}
	// figures
	const bh::Player& Pl = W.player;
	UpdateFigure(Figures[0], Pl.rig, Pl.pos, true, float(Pl.flash), 0.f, 1.f);
	for (size_t i = 0; i < W.enemies.size(); i++) {
		const bh::Enemy& E = *W.enemies[i];
		float Glow = 0.5f;
		if (E.dead) Glow = 0.1f;
		else if (E.state == bh::EState::Attack && E.cur && !E.cur->act.empty() && E.t < E.cur->act[0].first) Glow = 1.f + 2.2f * float(bh::sat(E.t / E.cur->act[0].first));
		else if (E.state == bh::EState::Alert) Glow = 2.f;
		else if (E.state == bh::EState::Idle || E.state == bh::EState::Sit) Glow = 0.3f;
		UpdateFigure(Figures[int32(i) + 1], E.rig, E.pos, E.active && !E.gone, float(E.flash), Glow, float(E.shrink));
	}
	UpdateUi();
}

void ABhController::PlayerTick(float Delta) {
	Super::PlayerTick(Delta);
	if (!Sim || bFinished || bTravelling) return;
	// test hook for the smoke run: leave for another level as the start menu would, once
	int32 TravelTo = 0;
	if (!GTravelTested && FParse::Value(FCommandLine::Get(), TEXT("BhasmaTravelTo="), TravelTo) && TravelTo != Level) { GTravelTested = true; Travel(TravelTo, true); return; }
	Frames++; FrameMsSum += Delta * 1000.0; FrameMsMax = FMath::Max(FrameMsMax, double(Delta) * 1000.0);

	double PadX = 0, PadY = 0, MouseX = 0, MouseY = 0;
	int32 Steps = 0;
	if (Bot) Steps = Speed;
	else {
		GatherInput(Delta, PadX, PadY, MouseX, MouseY);
		if (Sim->state == bh::WState::Title) {
			// test hook for the smoke run: work the start menu as a player would, one press a second, until that level is chosen and confirmed
			int32 Want = 0;
			if (!GTravelTested && FParse::Value(FCommandLine::Get(), TEXT("BhasmaMenuTest="), Want) && (MenuTestT += Delta) > 1.f) {
				MenuTestT = 0;
				Sim->input.press(Chosen == Want ? bh::A_confirm : Chosen < Want ? bh::A_targetRight : bh::A_targetLeft);
				if (Chosen == Want) GTravelTested = true;
			}
			PickLevel();
			if (bTravelling) { UpdateUi(); return; }
		}
	}
	PendingMouseX += MouseX; PendingMouseY += MouseY;
	if (!Bot || Speed == 1) { Acc += FMath::Min(double(Delta), 0.05); Steps = int32(FMath::FloorToDouble(Acc / StepDt + 1e-6)); Acc -= Steps * StepDt; }
	for (int32 i = 0; i < Steps && !bFinished; i++) {
		if (Bot) Bot->tick(StepDt);
		else { Sim->input.lookDX = PadX + PendingMouseX; Sim->input.lookDY = PadY + PendingMouseY; PendingMouseX = PendingMouseY = 0; }
		Sim->step(StepDt);
		SimSeconds += StepDt;
		if (Sim->bossState > 0) bBossSeen = true;
		HandleEvents();
		if (Bot && (Bot->done || (MaxSeconds > 0 && SimSeconds >= MaxSeconds))) {
			if (bDemo && ReportName.IsEmpty()) { // the demo is over: the controls go back to the player, as in the web game
				delete Bot; Bot = nullptr; Speed = 1; Acc = 0; Sim->input = bh::Input(); Ui.Status.Reset();
				break;
			}
			UpdateView(Delta); Finish(!ReportName.IsEmpty()); return;
		}
	}
	UpdateView(Delta);
	if (Sim->state == bh::WState::Leaving) { Travel(Data->nextLevel, true); return; } // the end screen was confirmed: on to the next level
	const bool bPaused = Sim->state == bh::WState::Pause;
	if (!Bot && bPaused != bShowMouseCursor) {
		bShowMouseCursor = bPaused;
		if (bPaused) SetInputMode(FInputModeGameAndUI().SetLockMouseToViewportBehavior(EMouseLockMode::DoNotLock).SetHideCursorDuringCapture(false));
		else SetInputMode(FInputModeGameOnly());
	}

	if (ShotAt >= 0 && !bShotDone && SimSeconds >= ShotAt) {
		bShotDone = true;
		const FString Dir = FPaths::ProjectSavedDir() / TEXT("BhasmaReview");
		IFileManager::Get().MakeDirectory(*Dir, true);
		FScreenshotRequest::RequestScreenshot(Dir / (ReportName.IsEmpty() ? FString(TEXT("shot")) : FPaths::GetBaseFilename(ReportName)) + TEXT(".png"), true, false);
	}
	if (ExitAt >= 0 && SimSeconds >= ExitAt) Finish(!ReportName.IsEmpty());
}

// Ends an automated run: writes the JSON report the smoke script reads, then quits with 0 or 1.
void ABhController::Finish(bool bWriteReport) {
	if (bFinished) return;
	bFinished = true;
	TArray<FString> Fail;
	if (!LoadError.IsEmpty()) Fail.Add(LoadError);
	if (!Sim) Fail.Add(TEXT("simulation did not start"));
	if (PartsExpected == 0 || PartsLoaded != PartsExpected) Fail.Add(FString::Printf(TEXT("grey-box meshes loaded %d of %d"), PartsLoaded, PartsExpected));
	if (Sim && Lights.Num() != int32(Sim->level.lights.size())) Fail.Add(TEXT("light count differs from level.json"));
	for (const TCHAR* Font : { TEXT("Eczar-400.ttf"), TEXT("RozhaOne-400.ttf"), TEXT("NotoSerifKannada-800.ttf") })
		if (!FPaths::FileExists(FPaths::ProjectContentDir() / TEXT("Bhasma/Fonts") / Font)) Fail.Add(FString(TEXT("missing font ")) + Font);
	FString BotJson = TEXT("null");
	if (Bot) {
		BotJson = Utf8(Bot->brief());
		if (Bot->nan) Fail.Add(TEXT("NaN position"));
		if (Bot->oob) Fail.Add(TEXT("player left the walkable area"));
		if (!Bot->stuck.empty()) Fail.Add(TEXT("bot got stuck: ") + Utf8(Bot->stuck[0]));
		if (bFromWell) { if (!bBossSeen) Fail.Add(TEXT("boss fight never started")); }
		else if (!Bot->cleared()) Fail.Add(TEXT("bot did not clear the level"));
	}
	const double AvgMs = Frames ? FrameMsSum / Frames : 0;
	if (bWriteReport) {
		FString Failures;
		for (const FString& F : Fail) Failures += FString::Printf(TEXT("%s\"%s\""), Failures.IsEmpty() ? TEXT("") : TEXT(", "), *F.ReplaceCharWithEscapedChar());
		const FString Json = FString::Printf(TEXT("{\n \"passed\": %s,\n \"level\": %d,\n \"failures\": [%s],\n \"simSeconds\": %.1f,\n \"frames\": %d,\n \"avgFrameMs\": %.2f,\n \"maxFrameMs\": %.1f,\n \"stepsPerFrame\": %d,\n \"meshes\": %d,\n \"lights\": %d,\n \"bossFightSeen\": %s,\n \"bot\": %s\n}\n"),
			Fail.Num() ? TEXT("false") : TEXT("true"), Level, *Failures, SimSeconds, Frames, AvgMs, FrameMsMax, Speed, PartsLoaded, Lights.Num(), bBossSeen ? TEXT("true") : TEXT("false"), *BotJson);
		const FString Dir = FPaths::ProjectSavedDir() / TEXT("BhasmaReview");
		IFileManager::Get().MakeDirectory(*Dir, true);
		FFileHelper::SaveStringToFile(Json, *(Dir / ReportName), FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM);
	}
	FPlatformMisc::RequestExitWithStatus(false, Fail.Num() ? 1 : 0);
}
