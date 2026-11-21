// Particles of the art pass: fire, embers, smoke, sparks, ash, dust. A port of the web game's two particle pools
// (fx.js): the same emitters with the same speeds, sizes and lifetimes, drawn as camera-facing quads with a flame
// and smoke material instead of round points. Positions are the web game's (metres, y up).
#pragma once
#include "CoreMinimal.h"
#include "UObject/GCObject.h"
#include "Math/RandomStream.h"
#include "Sim/BhCore.h"

class AActor;
class UInstancedStaticMeshComponent;
class UMaterialInterface;

struct FBhParticle {
	bh::V3 P, V;
	float Life = 0, MaxLife = 1, S0 = 0.1f, S1 = 0.1f, A0 = 1, Grav = 0, Drag = 0, Seed = 0, Flame = 0;
	FLinearColor C0 = FLinearColor::White, C1 = FLinearColor::White;
	bool bHoming = false;
};

// The streak a blade leaves while it can hurt: a ribbon through the last places of the weapon's base and tip
// (fx.js Trail: 22 samples, each fading over 0.16 s).
class UProceduralMeshComponent;
class FBhTrail : public FGCObject {
public:
	FBhTrail(AActor* Scene, const FLinearColor& Color);
	void Push(const FVector& Base, const FVector& Tip);   // Unreal centimetres
	void Tick(float Dt, float Gain);
	void Clear() { Samples.Reset(); }
	virtual void AddReferencedObjects(FReferenceCollector& Collector) override;
	virtual FString GetReferencerName() const override { return TEXT("FBhTrail"); }
private:
	struct FSample { FVector Base, Tip; float Age; };
	TArray<FSample> Samples;
	TObjectPtr<UProceduralMeshComponent> Mesh;
	FLinearColor Color;
	bool bMade = false;
};

// A hanging strip of cloth: a chain of points that falls, trails behind and never stretches (rig.js Ribbon).
// The hero's two sash tails. Positions are the web game's (metres, y up).
class FBhRibbon : public FGCObject {
public:
	FBhRibbon(AActor* Scene, UMaterialInterface* Mat, int32 InN = 8, double InSeg = 0.1, double InWidth = 0.1);
	void Tick(double Dt, const bh::V3& Anchor, const bh::V3& Back, const bh::V3& Side, double Time, double GroundY);
	void SetVisible(bool bOn);
	virtual void AddReferencedObjects(FReferenceCollector& Collector) override;
	virtual FString GetReferencerName() const override { return TEXT("FBhRibbon"); }
private:
	TArray<bh::V3> P, Q;
	TObjectPtr<UProceduralMeshComponent> Mesh;
	int32 N; double Seg, Width;
	bool bReady = false, bMade = false;
};

class FBhFx : public FGCObject {
public:
	explicit FBhFx(AActor* Scene);
	bool Ok() const { return AddC != nullptr && AlphaC != nullptr; }
	void Tick(float Dt, const FVector& CamPos, const bh::V3& Home);
	double AddGain = 6.0, SmokeAlpha = 1.0;   // set from look.json: how bright the glowing particles are at the scene's exposure

	void Fire(const bh::V3& P, double S, double Dt, double Rate);
	void Ember(const bh::V3& P, double S = 1);
	void Smoke(const bh::V3& P, double S = 1, double Dark = 0.1, double A = 0.3);
	void Sparks(const bh::V3& P, const bh::V3& Dir, int32 N = 12, double Speed = 6, const FLinearColor& Col = FLinearColor(2.0f, 1.2f, 0.5f));
	void Ash(const bh::V3& P, const bh::V3& Dir, int32 N = 10, double Speed = 3);
	void Dust(const bh::V3& P, int32 N = 6, double S = 1, double Col = 0.32);
	void Ring(const bh::V3& P, double Radius, int32 N = 46, double Col = 0.34);
	void Motes(const bh::V3& P, int32 N);
	void Crumble(const bh::V3& Base, double Height, int32 N = 60);
	void Glow(const bh::V3& P, double S, const FLinearColor& C, double Life = 0.25, double A = 0.8);
	void Heal(const bh::V3& P);
	void Splash(const bh::V3& P, int32 N = 5);
	void Dot(const bh::V3& P, const bh::V3& V, double Life, double S0, double S1, const FLinearColor& C, double A = 1.0); // one glowing point
	int32 Count() const { return Add.Num() + Alpha.Num(); }

	virtual void AddReferencedObjects(FReferenceCollector& Collector) override;
	virtual FString GetReferencerName() const override { return TEXT("FBhFx"); }

private:
	static constexpr int32 MaxAdd = 3000, MaxAlpha = 1400;
	TArray<FBhParticle> Add, Alpha;
	TObjectPtr<UInstancedStaticMeshComponent> AddC, AlphaC;
	FRandomStream R;
	double Rnd() { return R.FRand(); }
	FBhParticle* New(TArray<FBhParticle>& Pool, int32 Max);
	void Step(TArray<FBhParticle>& Pool, float Dt, const bh::V3& Home);
	void Draw(TArray<FBhParticle>& Pool, UInstancedStaticMeshComponent* C, int32 Max, const FVector& Cam, float Gain, float Alpha);
};
