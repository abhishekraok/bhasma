// The art scene of a level: sky, air, lights, scanned meshes and effects. All of it is data:
//   look.json   components by class name with their properties (set through reflection), console variables
//   scene.json  instanced meshes and placed components
// Both files are re-read while the game runs, so the look is tuned without compiling or restarting.
// What the simulation drives (fires that are lit, pickups, projectiles, figures) stays in ABhController.
#pragma once
#include "CoreMinimal.h"
#include "UObject/GCObject.h"

class AActor;
class UActorComponent;
class USceneComponent;
class UMaterialInterface;
class UStaticMesh;
namespace bh { struct Json; }

class FBhArt : public FGCObject {
public:
	FBhArt(AActor* InScene, int32 InLevel);

	// Folder that holds l<N>/look.json: -BhasmaArtDir= (the tracked unreal/art, while tuning) or Content/Bhasma/art.
	static FString Dir();
	static bool Exists(int32 Level);

	bool Build(FString& Error);   // false with Error set when a file is malformed or names something that does not exist
	void Tick(float Delta);       // rebuilds when a file changed
	UActorComponent* Find(const FString& Name) const;

	// values the controller reads
	double SimLightScale = 1.0;   // multiplier on the web game's light intensities
	double SimLightRadius = 12.0; // source radius of those lights, cm
	double Exposure = -1.5;       // fixed exposure, EV100-style as in the grey box
	double FxGain = 6.0, FxSmoke = 1.0; // brightness of glowing particles, opacity of smoke (look.json "fx")
	bool bSimLightVolumetric = true;
	bool bHideGreyBox = false;    // the scene replaces the exported grey-box meshes
	TArray<FString> HideParts;    // or only these grey-box parts (by name)
	int32 Components = 0, MeshKinds = 0, Instances = 0, Builds = 0;
	TArray<FString> Problems;     // every property, class or asset that could not be resolved in the last build

	virtual void AddReferencedObjects(FReferenceCollector& Collector) override;
	virtual FString GetReferencerName() const override { return TEXT("FBhArt"); }

private:
	TWeakObjectPtr<AActor> Scene;
	int32 Level = 1;
	TArray<TObjectPtr<UActorComponent>> Made;
	TMap<FString, TObjectPtr<UActorComponent>> Named;
	TArray<TObjectPtr<UObject>> Keep;
	FDateTime LookStamp, SceneStamp;
	double CheckT = 0;

	FString File(const TCHAR* Name) const;
	void Clear();
	bool LoadFile(const TCHAR* Name, bh::Json& Out, FString& Error) const;
	UActorComponent* Spawn(const bh::Json& J);
	void SetProps(UObject* Obj, const bh::Json& Props, const FString& Who);
	void AddInstances(const bh::Json& J);
};
