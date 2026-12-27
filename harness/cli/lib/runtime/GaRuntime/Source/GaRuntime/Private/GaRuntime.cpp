#include "CoreMinimal.h"
#include "DynamicRHI.h"
#include "HAL/PlatformFileManager.h"
#include "Modules/ModuleManager.h"
#include "Engine/World.h"
#include "Engine/Engine.h"
#include "Engine/GameViewportClient.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "InputKeyEventArgs.h"
#include "InputCoreTypes.h"
#include "ImageUtils.h"
#include "UnrealClient.h"
#include "Misc/FileHelper.h"
#include "Misc/App.h"
#include "Misc/CoreDelegates.h"
#include "Serialization/JsonSerializer.h"
#include "Dom/JsonObject.h"
#include "UObject/UnrealType.h"

namespace
{
using Obj = TSharedPtr<FJsonObject>;
using Value = TSharedPtr<FJsonValue>;
using List = TArray<Value>;

class FGaRuntime : public IModuleInterface
{
    Obj Route, Receipt;
    List Events, Samples;
    TWeakObjectPtr<UWorld> Playing;
    int32 Sequence = 0, Step = 0, Tick = 0, Image = 0;
    double Begin = 0;
    bool Done = false, Pending = false, Last = false;
    FString Media;
    FString Env(const TCHAR* Key) { return FPlatformMisc::GetEnvironmentVariable(Key); }

    void Fail(const TCHAR* Error)
    {
        UE_LOG(LogTemp, Error, TEXT("GA runtime: %s"), Error);
        Done = true;
        FPlatformMisc::RequestExitWithStatus(false, 5);
    }

    Value Field(const Obj& Spec, bool Write)
    {
        const FString Name = Spec->GetStringField(TEXT("node"));
        const FString Property = Spec->GetStringField(TEXT("property"));
        AActor* Actor = nullptr;
        if (Name == TEXT("@pawn")) Actor = Playing->GetFirstPlayerController()->GetPawn();
        else for (TActorIterator<AActor> It(Playing.Get()); It; ++It)
        {
            if (It->GetName() != Name && It->GetPathName() != Name) continue;
            if (Actor) return nullptr;
            Actor = *It;
        }
        if (!Actor) return nullptr;
        Obj Out = MakeShared<FJsonObject>();
        Out->Values = Spec->Values;
        Value Val;
        const int32 Axis = Property == TEXT("location.x") ? 0 : Property == TEXT("location.y") ? 1 :
            Property == TEXT("location.z") ? 2 : -1;
        if (Axis >= 0)
        {
            FVector Pos = Actor->GetActorLocation();
            if (Write)
            {
                Pos[Axis] = Spec->GetNumberField(TEXT("value"));
                if (!Actor->SetActorLocation(Pos)) return nullptr;
            }
            Val = MakeShared<FJsonValueNumber>(Actor->GetActorLocation()[Axis]);
        }
        else
        {
            FProperty* P = Actor->GetClass()->FindPropertyByName(FName(*Property));
            if (!P || P->ArrayDim != 1 || !P->HasAnyPropertyFlags(CPF_BlueprintVisible | CPF_SaveGame)) return nullptr;
            if (Write && (!P->HasAnyPropertyFlags(CPF_SaveGame) || P->HasAnyPropertyFlags(CPF_BlueprintReadOnly))) return nullptr;
            void* Ptr = P->ContainerPtrToValuePtr<void>(Actor);
            if (auto* B = CastField<FBoolProperty>(P))
            {
                if (Write) B->SetPropertyValue(Ptr, Spec->GetBoolField(TEXT("value")));
                Val = MakeShared<FJsonValueBoolean>(B->GetPropertyValue(Ptr));
            }
            else if (auto* N = CastField<FNumericProperty>(P))
            {
                if (N->IsFloatingPoint())
                {
                    if (Write) N->SetFloatingPointPropertyValue(Ptr, Spec->GetNumberField(TEXT("value")));
                    Val = MakeShared<FJsonValueNumber>(N->GetFloatingPointPropertyValue(Ptr));
                }
                else
                {
                    if (Write) N->SetIntPropertyValue(Ptr, static_cast<int64>(Spec->GetNumberField(TEXT("value"))));
                    Val = MakeShared<FJsonValueNumber>(static_cast<double>(N->GetSignedIntPropertyValue(Ptr)));
                }
            }
            else return nullptr;
        }
        Out->SetField(TEXT("value"), Val);
        return MakeShared<FJsonValueObject>(Out);
    }

    bool Snapshot(const Obj& Source, bool Write)
    {
        const List* Fields = nullptr;
        if (!Source->TryGetArrayField(Write ? TEXT("fields") : TEXT("snapshot"), Fields)) return !Write;
        List Values;
        for (const Value& Item : *Fields)
        {
            Value V = Field(Item->AsObject(), Write);
            if (!V) return false;
            Values.Add(V);
        }
        Obj State = MakeShared<FJsonObject>();
        State->SetNumberField(TEXT("version"), Source->GetNumberField(Write ? TEXT("version") : TEXT("saveVersion")));
        State->SetArrayField(TEXT("fields"), Values);
        Receipt->SetObjectField(Write ? TEXT("loadedSave") : TEXT("save"), State);
        return true;
    }

    void Keys(APlayerController* PC, const Obj& Block, bool Press)
    {
        for (const auto& A : Block->GetArrayField(TEXT("actions")))
        {
            FKey Key(*A->AsString());
            if (!Key.IsValid()) { Fail(TEXT("Unknown input key")); return; }
            PC->InputKey(FInputKeyEventArgs(GEngine->GameViewport->Viewport, 0, Key,
                Press ? IE_Pressed : IE_Released, Press ? 1.f : 0.f, false));
        }
    }

    void Pre(UWorld* World, ELevelTick, float)
    {
        if (Done || Pending || World->WorldType != EWorldType::Game || !GEngine->GameViewport) return;
        auto* PC = World->GetFirstPlayerController();
        if (!PC || !PC->IsLocalController()) return;
        if (!Playing.IsValid())
        {
            if (World->GetOutermost()->GetName() != Route->GetStringField(TEXT("scene"))) return;
            Playing = World;
            Receipt->SetStringField(TEXT("scene"), World->GetOutermost()->GetName());
            if (Route->HasTypedField<EJson::Object>(TEXT("save")) && !Snapshot(Route->GetObjectField(TEXT("save")), true))
            { Fail(TEXT("Cannot restore snapshot")); return; }
        }
        if (World != Playing.Get()) return;
        Begin = FPlatformTime::Seconds();
        if (Tick == 0) Keys(PC, Route->GetArrayField(TEXT("inputs"))[Step]->AsObject(), true);
    }

    void Post(UWorld* World, ELevelTick, float)
    {
        if (Done || Pending || World != Playing.Get() || Begin == 0) return;
        const List& Blocks = Route->GetArrayField(TEXT("inputs"));
        Obj Block = Blocks[Step]->AsObject();
        Obj Row = MakeShared<FJsonObject>();
        Row->SetNumberField(TEXT("ms"), (FPlatformTime::Seconds()-Begin)*1000);
        Row->SetNumberField(TEXT("memoryBytes"), static_cast<double>(FPlatformMemory::GetStats().UsedPhysical));
        Row->SetStringField(TEXT("zone"), Block->GetStringField(TEXT("zone")));
        if (GDynamicRHI && !FParse::Param(FCommandLine::Get(),TEXT("nullrhi")))
        {
            const uint32 Cycles = GDynamicRHI->RHIGetGPUFrameCycles(0);
            if (Cycles) Row->SetNumberField(TEXT("gpuMs"), FPlatformTime::ToMilliseconds(Cycles));
        }
        Samples.Add(MakeShared<FJsonValueObject>(Row));
        Begin = 0;
        if (++Tick >= Block->GetNumberField(TEXT("frames")))
        {
            Keys(World->GetFirstPlayerController(), Block, false);
            const List* Checks = nullptr;
            if (Block->TryGetArrayField(TEXT("observe"), Checks))
                for (const Value& Check : *Checks)
                {
                    Value V = Field(Check->AsObject(), false);
                    if (!V) { Fail(TEXT("Unresolved observation")); return; }
                    Events.Add(V);
                }
            Tick = 0;
            Last = ++Step == Blocks.Num();
        }
        Pending = true;
    }

    void FinishFrame()
    {
        if (Done || !Pending) return;
        Pending = false;
        if (Media == TEXT("record") || (Last && Media == TEXT("capture")))
        {
            FViewport* V = GEngine->GameViewport->Viewport;
            TArray<FColor> Pixels;
            if (!V || !GetViewportScreenShot(V, Pixels)) { Fail(TEXT("No frame")); return; }
            TArray64<uint8> Png;
            FImageUtils::PNGCompressImageArray(V->GetSizeXY().X, V->GetSizeXY().Y, Pixels, Png);
            FString File = FPaths::Combine(Env(TEXT("GA_FRAME_DIR")), FString::Printf(TEXT("%06d.png"),Image++));
            if (!FFileHelper::SaveArrayToFile(Png,*File)) { Fail(TEXT("PNG failed")); return; }
        }
        if (!Last) return;
        if (!Snapshot(Route, false)) { Fail(TEXT("Invalid snapshot")); return; }
        Receipt->SetArrayField(TEXT("events"),Events);
        Receipt->SetArrayField(TEXT("samples"),Samples);
        Receipt->SetNumberField(TEXT("consumed"),Step);
        Receipt->SetStringField(TEXT("quality"),FParse::Param(FCommandLine::Get(),TEXT("nullrhi")) ? TEXT("headless") : TEXT("display"));
        FString Text;
        auto Writer = TJsonWriterFactory<>::Create(&Text);
        if (!FJsonSerializer::Serialize(Receipt.ToSharedRef(),Writer) ||
            !FFileHelper::SaveStringToFile(Text,*Env(TEXT("GA_RECEIPT")),FFileHelper::EEncodingOptions::ForceUTF8WithoutBOM))
        { Fail(TEXT("Cannot write receipt")); return; }
        const FString Session = Env(TEXT("GA_SESSION"));
        if (!Session.IsEmpty())
        {
            const FString Marker = FPaths::Combine(Session, FString::Printf(TEXT("done-%d"), Sequence++));
            if (!FFileHelper::SaveStringToFile(TEXT("1"),*Marker)) { Fail(TEXT("Session write failure")); return; }
            const FString Next = FPaths::Combine(Session, FString::Printf(TEXT("go-%d"), Sequence));
            const FString Stop = FPaths::Combine(Session,TEXT("stop"));
            auto& Files = FPlatformFileManager::Get().GetPlatformFile();
            const double Deadline = FPlatformTime::Seconds()+60;
            while (!Files.FileExists(*Next) && !Files.FileExists(*Stop) && FPlatformTime::Seconds()<Deadline)
                FPlatformProcess::Sleep(0.004f);
            if (Files.FileExists(*Next))
            {
                FString Input;
                if (!FFileHelper::LoadFileToString(Input,*Env(TEXT("GA_PLAY_REQUEST"))) ||
                    !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Input),Route))
                { Fail(TEXT("Invalid session request")); return; }
                Playing.Reset();
                Receipt = MakeShared<FJsonObject>();
                Media.Reset();
                Route->TryGetStringField(TEXT("media"),Media);
                Events.Reset();
                Samples.Reset();
                Step = Tick = Image = 0;
                Last = false;
                return;
            }
        }
        Done = true;
        FPlatformMisc::RequestExit(false);
    }
public:
    virtual void StartupModule() override
    {
        const FString File = Env(TEXT("GA_PLAY_REQUEST"));
        if (File.IsEmpty() || IsRunningCommandlet() || GIsEditor) return;
        FString Text;
        if (!FFileHelper::LoadFileToString(Text,*File) ||
            !FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text),Route))
        { Fail(TEXT("Invalid request")); return; }
        Receipt = MakeShared<FJsonObject>();
        Route->TryGetStringField(TEXT("media"),Media);
        FMath::RandInit(static_cast<int32>(Route->GetNumberField(TEXT("seed"))));
        FApp::SetFixedDeltaTime(Route->GetNumberField(TEXT("stepMs"))/1000);
        FApp::SetUseFixedTimeStep(true);
        FWorldDelegates::OnWorldPreActorTick.AddRaw(this,&FGaRuntime::Pre);
        FWorldDelegates::OnWorldPostActorTick.AddRaw(this,&FGaRuntime::Post);
        FCoreDelegates::OnEndFrame.AddRaw(this,&FGaRuntime::FinishFrame);
    }
    virtual void ShutdownModule() override
    {
        FWorldDelegates::OnWorldPreActorTick.RemoveAll(this);
        FWorldDelegates::OnWorldPostActorTick.RemoveAll(this);
        FCoreDelegates::OnEndFrame.RemoveAll(this);
    }
};
}
IMPLEMENT_MODULE(FGaRuntime, GaRuntime)
