using UnrealBuildTool;
public class BhasmaTarget : TargetRules {
    public BhasmaTarget(TargetInfo Target) : base(Target) {
        Type = TargetType.Game;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        ExtraModuleNames.Add("Bhasma");
    }
}
