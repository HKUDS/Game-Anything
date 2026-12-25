using UnrealBuildTool;

public class GaRuntime : ModuleRules
{
    public GaRuntime(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.AddRange(new string[] {
            "Core", "CoreUObject", "Engine", "InputCore", "Json", "ImageCore", "RHI"
        });
    }
}
