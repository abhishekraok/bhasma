#include "BhAudio.h"
#include "Engine/World.h"
#include "Sound/SoundWave.h"
#include "Sound/SoundAttenuation.h"
#include "Components/AudioComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

FBhAudio::FBhAudio(UWorld* InWorld) : World(InWorld) {
	// Content/Bhasma/art/audio.json: {"name": "/Game/Art/Audio/snd_name.snd_name", ...}, written by build_art_audio.py
	FString Text;
	if (!FFileHelper::LoadFileToString(Text, *(FPaths::ProjectContentDir() / TEXT("Bhasma/art/audio.json")))) return;
	bh::Json J; std::string Err;
	if (!bh::Json::parse(std::string(TCHAR_TO_UTF8(*Text)), J, &Err)) return;
	for (const auto& KV : J.obj) {
		USoundWave* W = LoadObject<USoundWave>(nullptr, UTF8_TO_TCHAR(KV.second.s().c_str()));
		if (!W) { UE_LOG(LogTemp, Warning, TEXT("Bhasma audio: missing %s"), UTF8_TO_TCHAR(KV.second.s().c_str())); continue; }
		FString Name = UTF8_TO_TCHAR(KV.first.c_str());
		int32 Us;
		if (Name.FindLastChar(TEXT('_'), Us) && Name.Mid(Us + 1).IsNumeric()) Name = Name.Left(Us); // hit_2 is a variant of hit
		Cues.FindOrAdd(Name).Add(W);
	}
	Atten = NewObject<USoundAttenuation>();
	Atten->Attenuation.bAttenuate = true; Atten->Attenuation.bSpatialize = true;
	Atten->Attenuation.AttenuationShapeExtents = FVector(350.f);  // full volume within 3.5 m
	Atten->Attenuation.FalloffDistance = 3800.f;                  // gone by about 40 m
	UE_LOG(LogTemp, Display, TEXT("Bhasma audio: %d sounds"), Cues.Num());
}

void FBhAudio::AddReferencedObjects(FReferenceCollector& Collector) {
	for (auto& KV : Cues) Collector.AddReferencedObjects(KV.Value);
	Collector.AddReferencedObject(Atten);
	for (auto& KV : Beds) Collector.AddReferencedObject(KV.Value.C);
}

void FBhAudio::Play(const TCHAR* Name, const bh::V3* At, float Volume, float Pitch, float Delay) {
	if (Delay > 0) { FLater L; L.Name = Name; if (At) { L.At = *At; L.bAt = true; } L.Volume = Volume; L.Pitch = Pitch; L.T = Delay; Later.Add(L); return; }
	const TArray<TObjectPtr<USoundWave>>* V = Cues.Find(Name);
	UWorld* W = World.Get();
	if (!V || V->Num() == 0 || !W) return;
	USoundWave* S = (*V)[FMath::RandHelper(V->Num())];
	if (At) UGameplayStatics::PlaySoundAtLocation(W, S, FVector(At->x * 100.0, At->z * 100.0, At->y * 100.0), Volume, Pitch, 0.f, Atten);
	else UGameplayStatics::PlaySound2D(W, S, Volume, Pitch);
}

void FBhAudio::Bed(const TCHAR* Name, float Target) {
	FBed* B = Beds.Find(Name);
	if (!B) {
		const TArray<TObjectPtr<USoundWave>>* V = Cues.Find(Name);
		UWorld* W = World.Get();
		if (!V || V->Num() == 0 || !W) return;
		FBed N;
		N.C = UGameplayStatics::SpawnSound2D(W, (*V)[0], 1.f, 1.f, 0.f, nullptr, false, false); // not persistent, not auto-destroyed: it loops for the whole level
		if (!N.C) return;
		N.C->SetVolumeMultiplier(0.001f);
		B = &Beds.Add(Name, N);
	}
	B->Target = Target;
}

void FBhAudio::Tick(float Dt, int32 Zone, float Fire, int32 Boss, bool bDead, bool bPaused) {
	for (int32 i = Later.Num() - 1; i >= 0; i--) if ((Later[i].T -= Dt) <= 0) { const FLater L = Later[i]; Later.RemoveAtSwap(i); Play(*L.Name, L.bAt ? &L.At : nullptr, L.Volume, L.Pitch); }
	const bool bBoss = Boss > 0 && !bDead;
	for (int32 z = 0; z < 4; z++) Bed(*FString::Printf(TEXT("amb_z%d"), z), z == Zone ? 1.f : 0.f);
	Bed(TEXT("fire"), FMath::Clamp(Fire, 0.f, 1.f));
	Bed(TEXT("music_explore"), bBoss || bDead ? 0.f : 1.f);
	Bed(TEXT("music_boss1"), bBoss && Boss == 1 ? 1.f : 0.f);
	Bed(TEXT("music_boss2"), bBoss && Boss > 1 ? 1.f : 0.f);
	for (auto& KV : Beds) {
		FBed& B = KV.Value;
		if (!B.C) continue;
		const float Was = B.Vol;
		B.Vol = FMath::FInterpTo(B.Vol, bPaused ? B.Target * 0.35f : B.Target, Dt, 1.2f);
		if (Was < 0.01f && B.Vol >= 0.01f && KV.Key.StartsWith(TEXT("music_boss"))) B.C->Play(0.f); // the drums begin at the beginning
		B.C->SetVolumeMultiplier(FMath::Max(B.Vol, 0.001f));
	}
}
