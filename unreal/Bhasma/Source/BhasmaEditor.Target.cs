using UnrealBuildTool;
public class BhasmaEditorTarget : TargetRules {
    public BhasmaEditorTarget(TargetInfo Target) : base(Target) {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        ExtraModuleNames.Add("Bhasma");
    }
}
