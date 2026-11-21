// The Unreal side of Bhasma. The game itself is the plain C++ simulation in Sim/ (a port of the web
// game); these classes feed it input, step it at 60 Hz and show its state with grey-box shapes.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/Pawn.h"
#include "GameFramework/PlayerController.h"
#include <string>
#include "Bhasma.generated.h"

class UCameraComponent;
class UStaticMeshComponent;
class UStaticMesh;
class UMaterialInterface;
class UMaterialInstanceDynamic;
class UPointLightComponent;
class UDirectionalLightComponent;
class USkyLightComponent;
class UExponentialHeightFogComponent;
class SWidget;
class FBhArt;
class FBhFx;
class FBhTrail;
class FBhRibbon;
class FBhAudio;
class UPoseableMeshComponent;
struct FBhFireView { bool bSmoke = false, bEmberOnly = false, bNoParticles = false; float Rate = 55.f; };
namespace bh { struct GameData; struct World; struct Bot; struct V3; struct AnimData; struct Animator; }

// One fixed view of -BhasmaShots=: either a free camera (eye and look, web metres) or the game's own camera
// with the player put at a place.
struct FBhShot {
	FString Name;
	FVector Eye = FVector::ZeroVector, Look = FVector::ZeroVector;
	float Fov = 55.f, Settle = 3.f;
	bool bPlayer = false, bFree = false; // both: the player is put there (enemies near him wake) and the camera stands where the shot says
	double Px = 0, Pz = 0, Pyaw = 0;
};

UCLASS()
class BHASMA_API ABhGameMode : public AGameModeBase {
	GENERATED_BODY()
public:
	ABhGameMode();
};

UCLASS()
class BHASMA_API ABhPawn : public APawn {
	GENERATED_BODY()
public:
	ABhPawn();
	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
};

// What the HUD draws; rebuilt from the simulation every frame.
struct FBhUi {
	bool bTitle = true, bPause = false, bEnd = false, bHud = false, bBoss = false, bLock = false;
	float Hp = 1, MaxHp = 100, Stam = 1, MaxStam = 100, BossHp = 1, Fade = 0, HintA = 0, AreaA = 0, BigA = 0, StamFlash = 0, SomaFlash = 0;
	int32 Soma = 0, Tejas = 0;
	FVector2D LockPos = FVector2D::ZeroVector;
	FString Prompt, Hint, AreaKn, AreaEn, BigKn, BigEn, BossName, EndStats, Status;
	FString TitleKn, TitleEn, TitleSub, TitleLore, PauseKn, PauseEn, EndKn, EndEn, EndLore, StartLine;
	FString LevelLine, LevelKeys; // the start menu's list of levels and how to choose one
};

struct FBhFigure {
	UStaticMeshComponent *Body = nullptr, *Head = nullptr, *Weapon = nullptr, *ArmL = nullptr, *ArmR = nullptr, *Off = nullptr;
	UStaticMeshComponent *Head2 = nullptr, *Head3 = nullptr; // the three-headed boss
	UMaterialInstanceDynamic *Skin = nullptr, *HeadMat = nullptr;
	FLinearColor Base = FLinearColor::Gray;
	float Thick = 0.05f;
	bool bShield = false, bClaws = false;
	// art pass: the web game's own character as a skeletal mesh, posed joint by joint from the C++ rig
	UPoseableMeshComponent* Skel = nullptr;
	bh::Animator* Anim = nullptr;
	TArray<FName> Bones;        // the sixteen joints, in the rig's order
	TArray<FQuat> RefRot;       // each joint's rest rotation in the mesh's own space
	TArray<UMaterialInstanceDynamic*> SkelMats;
	TArray<FLinearColor> SkelGlow;
	float Scale = 1.f;
	FBhTrail* Trail = nullptr;  // the streak its weapon leaves while it can hurt
	bool bCrumbled = false;     // the burst of ash for its death has been shown
	// sound: what this figure was doing when last heard, so each change is voiced once
	int32 SndState = -1;
	double SndT = 0;
	bool bSwung = false, bShot = false, bWaved = false, bAggro = false;
	int32 StepHalf = 0;
};

UCLASS()
class BHASMA_API ABhController : public APlayerController {
	GENERATED_BODY()
public:
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void PlayerTick(float Delta) override;

	FBhUi Ui;

private:
	bh::GameData* Data = nullptr;
	bh::World* Sim = nullptr;
	bh::Bot* Bot = nullptr;
	TSharedPtr<SWidget> Hud;
	FString LoadError;

	// scene
	UPROPERTY() TObjectPtr<AActor> Scene;
	UPROPERTY() TObjectPtr<UMaterialInterface> SolidMat;
	UPROPERTY() TObjectPtr<UStaticMesh> Cube;
	UPROPERTY() TObjectPtr<UStaticMesh> Cylinder;
	UPROPERTY() TObjectPtr<UStaticMesh> Sphere;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> Mats;
	TArray<UPointLightComponent*> Lights;
	TArray<float> LightBase;
	TArray<UStaticMeshComponent*> FireGlows, PickupMeshes, ArrowMeshes, RingMeshes;
	TArray<float> RingAge, RingRadius;
	UStaticMeshComponent *GateMesh = nullptr, *StainMesh = nullptr, *WaveMesh = nullptr, *StrikeMesh = nullptr;
	UPointLightComponent *WaveLight = nullptr, *StrikeLight = nullptr;
	TArray<UStaticMeshComponent*> BoltMarks; // where a bolt from the sky is about to land
	float StrikeAge = 9, MenuTestT = 0;
	TArray<FBhFigure> Figures; // [0] is the player, then the enemies in spawn order
	int32 PartsLoaded = 0, PartsExpected = 0;

	// art pass: the data-driven scene of a level that has one (BhArt.h), and the grey-box parts it may hide
	FBhArt* Art = nullptr;
	TArray<TPair<FString, UStaticMeshComponent*>> GreyParts;
	int32 ArtBuilds = -1;
	bool bEvForced = false;
	TArray<UMaterialInstanceDynamic*> MandalaMats; // the yantra under each homa, then the arena's: glows once kindled
	TArray<float> MandalaOp;
	FBhRibbon* Ribbons[2] = { nullptr, nullptr };   // the hero's sash tails
	FBhAudio* Audio = nullptr;       // the web game's cues, beds and music
	void TickAudio(float Delta);
	int32 SndWorld = -1;
	bool bSndBossDead = false;
	FBhFx* Fx = nullptr;             // particles: fire, embers, smoke, sparks
	TArray<FBhFireView> FireView;    // how each fire of the level burns
	TArray<TPair<FVector, bool>> Diyas; // oil lamps: place (web metres) and whether lit
	void TickFx(float Delta);
	bh::AnimData* Anims = nullptr;   // the web game's clips and rig sizes (anims.json)
	double LastSimDt = 0;            // game time that passed in the last frame, for the figures' animation
	void BuildSkel(FBhFigure& F, const FString& RigKind, float Scale);
	void UpdateSkel(FBhFigure& F, const bh::V3& Feet, double Yaw, bool bVisible, float Flash, float Glow, float Shrink, bool bSwinging, float Delta);

	// -BhasmaShots=<file>: renders a list of fixed views to PNG, then quits (or waits for the file to change)
	FString ShotsFile, ShotsOut;
	TArray<FBhShot> Shots;
	FDateTime ShotsStamp;
	int32 ShotIndex = -1, ShotStage = 0;
	float ShotT = 0, ShotBusyT = 0;
	bool bShotsWatch = false, bShotCam = false;
	void LoadShots();
	void TickShots(float Delta);

	// run options (command line) and bookkeeping for the automated runs
	FString BotSkill, ReportName;
	bool bFromWell = false, bPad = false, bFinished = false, bTravelling = false, bSelHeld = false, bStartQueued = false;
	bool bDemo = false; // -BhasmaDemo: the bot plays for show, then hands the controls back
	int32 Speed = 1, Frames = 0;
	int32 Level = 1, Chosen = 1; // the level this map load is running, and the one picked on the start menu
	double Exposure = -1.5, PendingMouseX = 0, PendingMouseY = 0, Acc = 0, SimSeconds = 0, MaxSeconds = 0, ShotAt = -1, ExitAt = -1, FrameMsSum = 0, FrameMsMax = 0, BHeld = 0, FireScale = 0.6, FlickerT = 0;
	bool bBWasDown = false, bShotDone = false, bStickFlick = false, bBossSeen = false;

	bool LoadData();
	void BuildScene();
	void BuildFigure(FBhFigure& F, const FString& Kind, float Scale);
	UStaticMeshComponent* AddMesh(UStaticMesh* Mesh, UMaterialInterface* Mat, bool bMovable);
	UMaterialInstanceDynamic* MakeMat(const FLinearColor& Color, const FLinearColor& Glow = FLinearColor::Black, float Rough = 0.85f);
	void GatherInput(float Delta, double& PadLookX, double& PadLookY, double& MouseLookX, double& MouseLookY);
	void HandleEvents();
	void PickLevel();
	void Travel(int32 ToLevel, bool bGo);
	void UpdateView(float Delta);
	void UpdateFigure(FBhFigure& F, const bh::V3* Rig, const bh::V3& Feet, bool bVisible, float Flash, float Glow, float Shrink);
	void UpdateUi();
	void Finish(bool bWriteReport);
	FString Clean(const std::string& Text) const;
};
