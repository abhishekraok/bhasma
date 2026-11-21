#include "BhFx.h"
#include "GameFramework/Actor.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Materials/MaterialInterface.h"
#include "ProceduralMeshComponent.h"

// ---------------------------------------------------------------- weapon trail
namespace { const int32 TrailN = 22; const float TrailLife = 0.16f; }

FBhTrail::FBhTrail(AActor* Scene, const FLinearColor& InColor) : Color(InColor) {
	UMaterialInterface* Mat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Art/Mat/M_Trail.M_Trail"));
	if (!Mat) return;
	Mesh = NewObject<UProceduralMeshComponent>(Scene);
	Mesh->SetMobility(EComponentMobility::Movable);
	Mesh->SetupAttachment(Scene->GetRootComponent());
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->SetCastShadow(false);
	Mesh->RegisterComponent();
	Mesh->SetMaterial(0, Mat);
	Mesh->SetVisibility(false);
}
void FBhTrail::AddReferencedObjects(FReferenceCollector& Collector) { Collector.AddReferencedObject(Mesh); }
void FBhTrail::Push(const FVector& Base, const FVector& Tip) {
	Samples.Insert(FSample{ Base, Tip, 0.f }, 0);
	if (Samples.Num() > TrailN) Samples.SetNum(TrailN);
}
void FBhTrail::Tick(float Dt, float Gain) {
	if (!Mesh) return;
	for (FSample& S : Samples) S.Age += Dt;
	while (Samples.Num() && Samples.Last().Age > TrailLife) Samples.Pop(EAllowShrinking::No);
	const int32 M = Samples.Num();
	Mesh->SetVisibility(M > 1);
	if (M <= 1) return;
	TArray<FVector> V; TArray<FLinearColor> C; V.SetNumUninitialized(TrailN * 2); C.SetNumUninitialized(TrailN * 2);
	for (int32 i = 0; i < TrailN; i++) {
		const FSample& S = Samples[FMath::Min(i, M - 1)];
		const float A = i < M ? FMath::Pow(1.f - S.Age / TrailLife, 1.5f) : 0.f;
		V[i * 2] = S.Base; V[i * 2 + 1] = S.Tip;
		C[i * 2] = FLinearColor(Color.R * Gain, Color.G * Gain, Color.B * Gain, A * 0.05f); C[i * 2 + 1] = FLinearColor(Color.R * Gain, Color.G * Gain, Color.B * Gain, A * 0.6f);
	}
	if (!bMade) {
		TArray<int32> I;
		for (int32 i = 0; i < TrailN - 1; i++) { const int32 a = i * 2; I.Append({ a, a + 1, a + 2, a + 1, a + 3, a + 2 }); }
		Mesh->CreateMeshSection_LinearColor(0, V, I, TArray<FVector>(), TArray<FVector2D>(), C, TArray<FProcMeshTangent>(), false);
		Mesh->SetBoundsScale(50.f);
		bMade = true;
	} else Mesh->UpdateMeshSection_LinearColor(0, V, TArray<FVector>(), TArray<FVector2D>(), C, TArray<FProcMeshTangent>());
}

// ---------------------------------------------------------------- sash
FBhRibbon::FBhRibbon(AActor* Scene, UMaterialInterface* Mat, int32 InN, double InSeg, double InWidth) : N(InN), Seg(InSeg), Width(InWidth) {
	P.SetNum(N); Q.SetNum(N);
	if (!Mat) return;
	Mesh = NewObject<UProceduralMeshComponent>(Scene);
	Mesh->SetMobility(EComponentMobility::Movable);
	Mesh->SetupAttachment(Scene->GetRootComponent());
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->RegisterComponent();
	Mesh->SetMaterial(0, Mat);
}
void FBhRibbon::AddReferencedObjects(FReferenceCollector& Collector) { Collector.AddReferencedObject(Mesh); }
void FBhRibbon::SetVisible(bool bOn) { if (Mesh) Mesh->SetVisibility(bOn); }
void FBhRibbon::Tick(double Dt, const bh::V3& Anchor, const bh::V3& Back, const bh::V3& Side, double Time, double GroundY) {
	if (!Mesh) return;
	if (!bReady || P[0].distSqTo(Anchor) > 9.0) { for (int32 i = 0; i < N; i++) { P[i] = bh::V3(Anchor.x, Anchor.y - i * Seg, Anchor.z); Q[i] = P[i]; } bReady = true; }
	if (Dt > 0) {
		const double G = 9 * Dt * Dt;
		P[0] = Anchor;
		for (int32 i = 1; i < N; i++) {
			const bh::V3 D = (P[i] - Q[i]) * 0.94;
			Q[i] = P[i];
			P[i] += D; P[i].y -= G;
			const double W = FMath::Sin(Time * 2.3 + i * 0.7) * 0.6 + 0.5;
			P[i] += Back * ((1.6 + W) * Dt * Dt * 3);
			P[i] += Side * (FMath::Sin(Time * 1.7 + i) * Dt * Dt * 1.5);
		}
		for (int32 k = 0; k < 3; k++) for (int32 i = 1; i < N; i++) { // the cloth does not stretch, and lies on the ground
			const bh::V3 D = P[i] - P[i - 1]; const double L = FMath::Max(D.len(), 1e-5);
			P[i] += D * ((Seg - L) / L);
			if (P[i].y < GroundY + 0.03) P[i].y = GroundY + 0.03;
		}
	} else P[0] = Anchor;
	TArray<FVector> V, Nm; V.SetNumUninitialized(N * 2); Nm.SetNumUninitialized(N * 2);
	TArray<FVector2D> Uv; Uv.SetNumUninitialized(N * 2);
	TArray<FProcMeshTangent> Tg; Tg.SetNumUninitialized(N * 2);
	TArray<FLinearColor> Cl; Cl.Init(FLinearColor::White, N * 2);
	const FVector S(Side.x, Side.z, Side.y), Out(Back.x, Back.z, Back.y);
	for (int32 i = 0; i < N; i++) {
		const double W = Width * (1.0 - double(i) / N * 0.35) * 50.0; // half the width, in centimetres
		const FVector C(P[i].x * 100.0, P[i].z * 100.0, P[i].y * 100.0);
		V[i * 2] = C + S * W; V[i * 2 + 1] = C - S * W;
		const bh::V3 Along = i + 1 < N ? P[i + 1] - P[i] : P[i] - P[i - 1];
		FVector Nrm = FVector::CrossProduct(FVector(Along.x, Along.z, Along.y), S).GetSafeNormal(1e-4, Out);
		if (FVector::DotProduct(Nrm, Out) < 0) Nrm = -Nrm; // the cloth faces away from the body, so it is lit from where it is seen
		Nm[i * 2] = Nm[i * 2 + 1] = Nrm;
		// a full tangent frame and texture coordinates: without them the shading basis of a generated mesh can collapse and it draws black
		const FVector T = (S - Nrm * FVector::DotProduct(S, Nrm)).GetSafeNormal(1e-4, FVector::CrossProduct(Nrm, FVector::UpVector).GetSafeNormal(1e-4, FVector::ForwardVector));
		Tg[i * 2] = Tg[i * 2 + 1] = FProcMeshTangent(T, false);
		Uv[i * 2] = FVector2D(0, double(i) / N); Uv[i * 2 + 1] = FVector2D(1, double(i) / N);
	}
	if (!bMade) {
		TArray<int32> I;
		for (int32 i = 0; i < N - 1; i++) { const int32 a = i * 2; I.Append({ a, a + 1, a + 2, a + 1, a + 3, a + 2 }); }
		Mesh->CreateMeshSection_LinearColor(0, V, I, Nm, Uv, Cl, Tg, false);
		Mesh->SetBoundsScale(50.f);
		bMade = true;
	} else Mesh->UpdateMeshSection_LinearColor(0, V, Nm, Uv, Cl, Tg);
}

FBhFx::FBhFx(AActor* Scene) : R(20261121) {
	UStaticMesh* Plane = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane"));
	UMaterialInterface* AddMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Art/Mat/M_FxAdd.M_FxAdd"));
	UMaterialInterface* AlphaMat = LoadObject<UMaterialInterface>(nullptr, TEXT("/Game/Art/Mat/M_FxSmoke.M_FxSmoke"));
	if (!Plane || !AddMat || !AlphaMat) { UE_LOG(LogTemp, Error, TEXT("Bhasma fx: missing the plane or the particle materials (unreal/art.ps1 build_art_fx)")); return; }
	const auto Make = [&](UMaterialInterface* Mat, int32 Max) {
		UInstancedStaticMeshComponent* C = NewObject<UInstancedStaticMeshComponent>(Scene);
		C->SetMobility(EComponentMobility::Movable);
		C->SetupAttachment(Scene->GetRootComponent());
		C->SetStaticMesh(Plane);
		C->SetMaterial(0, Mat);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetCastShadow(false);
		C->SetNumCustomDataFloats(7); // colour (3), alpha, age 0..1, seed, flame
		C->bDisableCollision = true;
		C->RegisterComponent();
		// the pool never changes size: dead particles are drawn at zero size
		TArray<FTransform> T; T.Init(FTransform(FQuat::Identity, FVector(0, 0, -100000), FVector::ZeroVector), Max);
		C->AddInstances(T, false, true);
		C->SetBoundsScale(1000.f); // instances move every frame; do not cull by the first frame's bounds
		return C;
	};
	AddC = Make(AddMat, MaxAdd);
	AlphaC = Make(AlphaMat, MaxAlpha);
}

void FBhFx::AddReferencedObjects(FReferenceCollector& Collector) { Collector.AddReferencedObject(AddC); Collector.AddReferencedObject(AlphaC); }

FBhParticle* FBhFx::New(TArray<FBhParticle>& Pool, int32 Max) {
	if (Pool.Num() >= Max) return nullptr;
	FBhParticle& P = Pool.AddDefaulted_GetRef();
	P.Seed = float(Rnd());
	return &P;
}

void FBhFx::Step(TArray<FBhParticle>& Pool, float Dt, const bh::V3& Home) {
	for (int32 i = 0; i < Pool.Num();) {
		FBhParticle& P = Pool[i];
		P.Life -= Dt;
		if (P.Life <= 0) { Pool.RemoveAtSwap(i, EAllowShrinking::No); continue; }
		const double K = 1.0 - P.Life / P.MaxLife;
		if (P.bHoming) { // a mote of tejas, drawn to the player
			const bh::V3 D(Home.x - P.P.x, Home.y + 1.1 - P.P.y, Home.z - P.P.z);
			const double Len = FMath::Max(D.len(), 1e-6), Pull = 30 * K * K + 2;
			P.V += D * (Pull * Dt / Len);
			if (Len < 0.35 && K > 0.2) P.Life = 0.001f;
		}
		const double Dr = FMath::Exp(-P.Drag * Dt);
		P.V.x *= Dr; P.V.y = P.V.y * Dr - P.Grav * Dt; P.V.z *= Dr;
		P.P += P.V * Dt;
		i++;
	}
}

void FBhFx::Draw(TArray<FBhParticle>& Pool, UInstancedStaticMeshComponent* C, int32 Max, const FVector& Cam, float Gain, float AlphaK) {
	TArray<FTransform> T; T.SetNumUninitialized(Max);
	const FTransform Hidden(FQuat::Identity, FVector(0, 0, -100000), FVector::ZeroVector);
	TArray<float> Data; Data.SetNumUninitialized(7);
	for (int32 i = 0; i < Max; i++) {
		if (i >= Pool.Num()) { T[i] = Hidden; continue; }
		const FBhParticle& P = Pool[i];
		const float K = 1.f - P.Life / P.MaxLife, Size = FMath::Lerp(P.S0, P.S1, K);
		const float Fade = K < 0.12f ? K / 0.12f : 1.f - (K - 0.12f) / 0.88f;
		const FVector Pos(P.P.x * 100.0, P.P.z * 100.0, P.P.y * 100.0);
		FVector Z = (Cam - Pos).GetSafeNormal(1e-4, FVector::UpVector);
		FVector Y = FVector::UpVector;
		if (P.Flame > 0.5f) { // flames lean the way they move
			const FVector Vel(P.V.x, P.V.z, P.V.y);
			Y = Vel.GetSafeNormal(1e-3, FVector::UpVector);
		}
		Y = (Y - Z * FVector::DotProduct(Y, Z)).GetSafeNormal(1e-4, FVector::RightVector);
		const FVector X = FVector::CrossProduct(Y, Z);
		const float Stretch = P.Flame > 0.5f ? 1.5f : 1.f;
		T[i] = FTransform(FMatrix(X, Y, Z, FVector::ZeroVector).ToQuat(), Pos, FVector(Size, Size * Stretch, 1.f));
		const FLinearColor Col = FMath::Lerp(P.C0, P.C1, K);
		Data[0] = Col.R * Gain; Data[1] = Col.G * Gain; Data[2] = Col.B * Gain; Data[3] = P.A0 * Fade * AlphaK; Data[4] = K; Data[5] = P.Seed; Data[6] = P.Flame;
		C->SetCustomData(i, Data, false);
	}
	C->BatchUpdateInstancesTransforms(0, T, true, true, false);
}

void FBhFx::Tick(float Dt, const FVector& CamPos, const bh::V3& Home) {
	if (!Ok()) return;
	Step(Add, Dt, Home); Step(Alpha, Dt, Home);
	Draw(Add, AddC, MaxAdd, CamPos, float(AddGain), 1.f);
	Draw(Alpha, AlphaC, MaxAlpha, CamPos, 1.f, float(SmokeAlpha));
}

// ---------------------------------------------------------------- emitters (fx.js)
void FBhFx::Dot(const bh::V3& P, const bh::V3& V, double Life, double S0, double S1, const FLinearColor& C, double A) {
	if (FBhParticle* Q = New(Add, MaxAdd)) { Q->P = P; Q->V = V; Q->Life = Q->MaxLife = float(Life); Q->S0 = float(S0); Q->S1 = float(S1); Q->C0 = Q->C1 = C; Q->A0 = float(A); }
}
void FBhFx::Fire(const bh::V3& P, double S, double Dt, double Rate) {
	// the web game draws about 55 soft points a second; with a flame shape on each, fewer and larger read better
	double N = Rate * Dt * 0.55; int32 Count = int32(N) + (Rnd() < FMath::Fmod(N, 1.0) ? 1 : 0);
	for (int32 i = 0; i < Count; i++) if (FBhParticle* Q = New(Add, MaxAdd)) {
		const double A = Rnd() * 6.28, Rr = Rnd() * 0.22 * S;
		Q->P = bh::V3(P.x + FMath::Cos(A) * Rr, P.y + Rnd() * 0.1 * S, P.z + FMath::Sin(A) * Rr);
		Q->V = bh::V3((Rnd() - 0.5) * 0.3 * S, (0.9 + Rnd() * 1.1) * S, (Rnd() - 0.5) * 0.3 * S);
		Q->Life = Q->MaxLife = float(0.5 + Rnd() * 0.5); Q->S0 = float((0.46 + Rnd() * 0.3) * S); Q->S1 = float(0.11 * S);
		Q->C0 = FLinearColor(1.0f, 0.62f, 0.2f); Q->C1 = FLinearColor(0.9f, 0.12f, 0.02f); Q->A0 = 0.55f; Q->Drag = 0.6f; Q->Flame = 1.f;
	}
	if (Rnd() < Dt * 9 * S) Ember(P, S);
}
void FBhFx::Ember(const bh::V3& P, double S) {
	if (FBhParticle* Q = New(Add, MaxAdd)) {
		Q->P = bh::V3(P.x + (Rnd() - 0.5) * 0.3 * S, P.y + 0.3 * S, P.z + (Rnd() - 0.5) * 0.3 * S);
		Q->V = bh::V3((Rnd() - 0.5) * 0.9, 1.4 + Rnd() * 1.6, (Rnd() - 0.5) * 0.9);
		Q->Life = Q->MaxLife = float(1.2 + Rnd() * 1.6); Q->S0 = 0.05f; Q->S1 = 0.014f;
		Q->C0 = FLinearColor(1.6f, 0.7f, 0.2f) * 3.f; Q->C1 = FLinearColor(1.0f, 0.15f, 0.02f) * 3.f; Q->Grav = -0.3f; Q->Drag = 0.5f;
	}
}
void FBhFx::Smoke(const bh::V3& P, double S, double Dark, double A) {
	if (FBhParticle* Q = New(Alpha, MaxAlpha)) {
		Q->P = bh::V3(P.x + (Rnd() - 0.5) * 0.3 * S, P.y, P.z + (Rnd() - 0.5) * 0.3 * S);
		Q->V = bh::V3((Rnd() - 0.5) * 0.3, 0.5 + Rnd() * 0.5, (Rnd() - 0.5) * 0.3);
		Q->Life = Q->MaxLife = float(1.6 + Rnd() * 1.4); Q->S0 = float(0.5 * S); Q->S1 = float(1.9 * S);
		Q->C0 = Q->C1 = FLinearColor(float(Dark), float(Dark), float(Dark * 1.1)); Q->A0 = float(A); Q->Drag = 0.4f;
	}
}
void FBhFx::Sparks(const bh::V3& P, const bh::V3& Dir, int32 N, double Speed, const FLinearColor& Col) {
	for (int32 i = 0; i < N; i++) if (FBhParticle* Q = New(Add, MaxAdd)) {
		const double Sx = (Rnd() - 0.5) * 1.6, Sy = (Rnd() - 0.2) * 1.4, Sz = (Rnd() - 0.5) * 1.6, V = Speed * (0.4 + Rnd() * 0.9);
		Q->P = P; Q->V = bh::V3((Dir.x + Sx) * V, (Dir.y + Sy) * V, (Dir.z + Sz) * V);
		Q->Life = Q->MaxLife = float(0.18 + Rnd() * 0.3); Q->S0 = 0.07f; Q->S1 = 0.015f;
		Q->C0 = Col * 3.f; Q->C1 = FLinearColor(Col.R * 0.6f, Col.G * 0.2f, 0.02f) * 3.f; Q->Grav = 12.f; Q->Drag = 2.2f;
	}
	Glow(P, 1.3, Col, 0.09, 0.75);
}
void FBhFx::Ash(const bh::V3& P, const bh::V3& Dir, int32 N, double Speed) {
	for (int32 i = 0; i < N; i++) if (FBhParticle* Q = New(Alpha, MaxAlpha)) {
		const double V = Speed * (0.3 + Rnd());
		Q->P = P; Q->V = bh::V3((Dir.x + (Rnd() - 0.5) * 1.3) * V, (Dir.y + Rnd() * 0.8) * V, (Dir.z + (Rnd() - 0.5) * 1.3) * V);
		Q->Life = Q->MaxLife = float(0.5 + Rnd() * 0.5); Q->S0 = 0.14f; Q->S1 = 0.5f;
		Q->C0 = Q->C1 = FLinearColor(0.16f, 0.14f, 0.13f); Q->A0 = 0.55f; Q->Grav = 1.5f; Q->Drag = 2.5f;
	}
}
void FBhFx::Dust(const bh::V3& P, int32 N, double S, double Col) {
	for (int32 i = 0; i < N; i++) if (FBhParticle* Q = New(Alpha, MaxAlpha)) {
		const double A = Rnd() * 6.28, V = (0.5 + Rnd()) * S;
		Q->P = bh::V3(P.x + FMath::Cos(A) * 0.15, P.y + 0.06, P.z + FMath::Sin(A) * 0.15); Q->V = bh::V3(FMath::Cos(A) * V, 0.25 + Rnd() * 0.5, FMath::Sin(A) * V);
		Q->Life = Q->MaxLife = float(0.5 + Rnd() * 0.5); Q->S0 = float(0.2 * S); Q->S1 = float(0.85 * S);
		Q->C0 = Q->C1 = FLinearColor(float(Col), float(Col * 0.92), float(Col * 0.82)); Q->A0 = 0.22f; Q->Drag = 2.5f;
	}
}
void FBhFx::Ring(const bh::V3& P, double Radius, int32 N, double Col) {
	for (int32 i = 0; i < N; i++) if (FBhParticle* Q = New(Alpha, MaxAlpha)) {
		const double A = (double(i) / N) * 6.28 + Rnd() * 0.1, V = Radius * (1.6 + Rnd() * 0.5);
		Q->P = bh::V3(P.x + FMath::Cos(A) * 0.4, P.y + 0.1, P.z + FMath::Sin(A) * 0.4); Q->V = bh::V3(FMath::Cos(A) * V, 0.3 + Rnd() * 0.7, FMath::Sin(A) * V);
		Q->Life = Q->MaxLife = float(0.7 + Rnd() * 0.4); Q->S0 = 0.5f; Q->S1 = 1.9f;
		Q->C0 = Q->C1 = FLinearColor(float(Col), float(Col * 0.92), float(Col * 0.82)); Q->A0 = 0.3f; Q->Drag = 2.6f;
	}
}
void FBhFx::Motes(const bh::V3& P, int32 N) {
	for (int32 i = 0; i < N; i++) if (FBhParticle* Q = New(Add, MaxAdd)) {
		const double A = Rnd() * 6.28, V = 1.5 + Rnd() * 2.5;
		Q->P = bh::V3(P.x, P.y + 0.6 + Rnd() * 0.8, P.z); Q->V = bh::V3(FMath::Cos(A) * V, 1.5 + Rnd() * 2.5, FMath::Sin(A) * V);
		Q->Life = Q->MaxLife = float(1.3 + Rnd() * 0.5); Q->S0 = 0.1f; Q->S1 = 0.045f;
		Q->C0 = FLinearColor(1.5f, 1.15f, 0.6f) * 3.f; Q->C1 = FLinearColor(1.4f, 0.9f, 0.3f) * 3.f; Q->Drag = 2.2f; Q->bHoming = true;
	}
}
void FBhFx::Crumble(const bh::V3& Base, double Height, int32 N) {
	for (int32 i = 0; i < N; i++) {
		const bh::V3 P(Base.x + (Rnd() - 0.5) * 0.9, Base.y + Rnd() * 0.5, Base.z + (Rnd() - 0.5) * 1.6);
		if (i % 3 == 0) {
			if (FBhParticle* Q = New(Add, MaxAdd)) {
				Q->P = P; Q->V = bh::V3((Rnd() - 0.5) * 0.8, 0.6 + Rnd() * 1.6, (Rnd() - 0.5) * 0.8);
				Q->Life = Q->MaxLife = float(1 + Rnd() * 1.4); Q->S0 = 0.055f; Q->S1 = 0.015f;
				Q->C0 = FLinearColor(1.6f, 0.6f, 0.15f) * 3.f; Q->C1 = FLinearColor(0.8f, 0.1f, 0.0f) * 3.f; Q->Grav = -0.4f; Q->Drag = 0.6f;
			}
		} else if (FBhParticle* Q = New(Alpha, MaxAlpha)) {
			Q->P = P; Q->V = bh::V3((Rnd() - 0.5) * 0.5, 0.3 + Rnd() * 0.9, (Rnd() - 0.5) * 0.5);
			Q->Life = Q->MaxLife = float(1.2 + Rnd() * 1.2); Q->S0 = 0.25f; Q->S1 = float(0.8 * (Height / 1.8));
			Q->C0 = Q->C1 = FLinearColor(0.13f, 0.12f, 0.12f); Q->A0 = 0.5f; Q->Drag = 0.8f;
		}
	}
}
void FBhFx::Glow(const bh::V3& P, double S, const FLinearColor& C, double Life, double A) { Dot(P, bh::V3(), Life, S, S * 0.3, C, A); }
void FBhFx::Heal(const bh::V3& P) {
	for (int32 i = 0; i < 3; i++) {
		const double A = Rnd() * 6.28, Rr = 0.3 + Rnd() * 0.3;
		Dot(bh::V3(P.x + FMath::Cos(A) * Rr, P.y + Rnd() * 0.4, P.z + FMath::Sin(A) * Rr), bh::V3(0, 1 + Rnd() * 1.2, 0), 0.8 + Rnd() * 0.5, 0.08, 0.025, FLinearColor(0.9f, 1.4f, 0.45f) * 3.f);
	}
}
void FBhFx::Splash(const bh::V3& P, int32 N) {
	for (int32 i = 0; i < N; i++) if (FBhParticle* Q = New(Add, MaxAdd)) {
		const double A = Rnd() * 6.28, V = 0.8 + Rnd() * 1.4;
		Q->P = bh::V3(P.x, P.y + 0.05, P.z); Q->V = bh::V3(FMath::Cos(A) * V, 1.2 + Rnd() * 1.6, FMath::Sin(A) * V);
		Q->Life = Q->MaxLife = float(0.35 + Rnd() * 0.25); Q->S0 = 0.06f; Q->S1 = 0.025f;
		Q->C0 = Q->C1 = FLinearColor(0.35f, 0.5f, 0.7f); Q->A0 = 0.7f; Q->Grav = 9.f; Q->Drag = 0.6f;
	}
}
