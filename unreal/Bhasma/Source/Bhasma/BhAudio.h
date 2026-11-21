// Sound of the art pass: the web game's own cues, beds and music, rendered to WAV by its synthesiser at export
// and played here. Cues are named as in audio.js; a name with variants (hit_0, hit_1...) plays one at random.
#pragma once
#include "CoreMinimal.h"
#include "UObject/GCObject.h"
#include "Sim/BhCore.h"

class UWorld;
class USoundWave;
class USoundAttenuation;
class UAudioComponent;

class FBhAudio : public FGCObject {
public:
	explicit FBhAudio(UWorld* InWorld);
	bool Ok() const { return Cues.Num() > 0; }
	// At: where in the world (web metres); null plays it unplaced, as the player's own sounds and the UI are
	void Play(const TCHAR* Name, const bh::V3* At = nullptr, float Volume = 1.f, float Pitch = 1.f, float Delay = 0.f);
	// zone 0..3 picks the bed; fire 0..1 is how near a fire burns; boss 0 none, 1 fight, 2 second phase
	void Tick(float Dt, int32 Zone, float Fire, int32 Boss, bool bDead, bool bPaused);
	int32 Count() const { return Cues.Num(); }

	virtual void AddReferencedObjects(FReferenceCollector& Collector) override;
	virtual FString GetReferencerName() const override { return TEXT("FBhAudio"); }

private:
	TWeakObjectPtr<UWorld> World;
	TMap<FString, TArray<TObjectPtr<USoundWave>>> Cues;
	TObjectPtr<USoundAttenuation> Atten;
	struct FBed { TObjectPtr<UAudioComponent> C; float Vol = 0, Target = 0; };
	TMap<FString, FBed> Beds;
	struct FLater { FString Name; bh::V3 At; bool bAt = false; float Volume = 1, Pitch = 1, T = 0; };
	TArray<FLater> Later;
	void Bed(const TCHAR* Name, float Target);
};
