// Isolated haptic adapter for Joaninha V182. No change to update/storage code.
#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <CoreHaptics/CoreHaptics.h>
#import <AudioToolbox/AudioToolbox.h>
#import <objc/runtime.h>

typedef void (^HapticReply)(id _Nullable, NSString * _Nullable);
typedef void (*RuntimeHandler)(id, SEL, WKUserContentController *, WKScriptMessage *, HapticReply);
typedef void (*RegisterHandler)(id, SEL, id<WKScriptMessageHandlerWithReply>, WKContentWorld *, NSString *);
static RuntimeHandler PreviousRuntime;
static RegisterHandler PreviousRegister;
static CHHapticEngine *Engine;
static id<CHHapticPatternPlayer> LastPlayer;
static BOOL EngineRunning;
static UIImpactFeedbackGenerator *Impact;
static NSTimeInterval LastPulse;
static const char RegisteredKey;
static NSString *const HandlerName = @"joaninhaHaptics";

static BOOL HardwareSupported(void) {
    return [CHHapticEngine capabilitiesForHardware].supportsHaptics;
}
static BOOL PrepareEngine(void) {
    if (!HardwareSupported()) return NO;
    NSError *error = nil;
    if (!Engine) {
        Engine = [[CHHapticEngine alloc] initAndReturnError:&error];
        if (!Engine) return NO;
        Engine.playsHapticsOnly = YES;
        Engine.autoShutdownEnabled = YES;
        Engine.stoppedHandler = ^(__unused CHHapticEngineStoppedReason reason) {
            dispatch_async(dispatch_get_main_queue(), ^{ EngineRunning = NO; });
        };
        Engine.resetHandler = ^{
            dispatch_async(dispatch_get_main_queue(), ^{ EngineRunning = NO; });
        };
    }
    if (!EngineRunning) {
        error = nil;
        EngineRunning = [Engine startAndReturnError:&error];
    }
    return EngineRunning;
}
static NSString *PlayStep(void) {
    if (PrepareEngine()) {
        NSError *error = nil;
        CHHapticEventParameter *intensity =
            [[CHHapticEventParameter alloc] initWithParameterID:CHHapticEventParameterIDHapticIntensity value:0.58];
        CHHapticEventParameter *sharpness =
            [[CHHapticEventParameter alloc] initWithParameterID:CHHapticEventParameterIDHapticSharpness value:0.48];
        CHHapticEvent *event = [[CHHapticEvent alloc] initWithEventType:CHHapticEventTypeHapticTransient
               parameters:@[intensity, sharpness] relativeTime:0];
        CHHapticPattern *pattern = [[CHHapticPattern alloc] initWithEvents:@[event] parameters:@[] error:&error];
        id<CHHapticPatternPlayer> player = pattern ? [Engine createPlayerWithPattern:pattern error:&error] : nil;
        if (player) {
            LastPlayer = player;
            if ([player startAtTime:CHHapticTimeImmediate error:&error]) return @"coreHaptics";
            LastPlayer = nil;
        }
        EngineRunning = NO;
    }
    if (!Impact) Impact = [[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleMedium];
    [Impact impactOccurred];
    [Impact prepare];
    return @"impact";
}

static void HandleJoaninhaHaptic(WKScriptMessage *message,HapticReply reply) {
    void (^work)(void) = ^{
        WKFrameInfo *frame = message.frameInfo;
        if (!frame.isMainFrame ||
            !(frame.request.URL.isFileURL || [frame.securityOrigin.protocol isEqualToString:@"file"])) {
            if (reply) reply(nil, @"Haptic command rejected: not a local main frame");
            return;
        }
        NSDictionary *body = [message.body isKindOfClass:NSDictionary.class] ? message.body : @{};
        NSString *action = [body[@"action"] isKindOfClass:NSString.class] ? body[@"action"] : @"";
        NSString *mode = @"idle";
        if ([action isEqualToString:@"ping"]) {
            mode = @"bridge";
        } else if ([action isEqualToString:@"stop"]) {
            Impact = nil; LastPulse = 0;
        } else if (UIApplication.sharedApplication.applicationState != UIApplicationStateActive) {
            if (reply) reply(nil, @"Application not active");
            return;
        } else if ([action isEqualToString:@"prepare"]) {
            LastPulse = 0;
            Impact = [[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleMedium];
            [Impact prepare];
            mode = PrepareEngine() ? @"coreHaptics" : @"impact";
        } else if ([action isEqualToString:@"step"]) {
            NSTimeInterval now = NSProcessInfo.processInfo.systemUptime;
            if (now - LastPulse >= 0.10) {
                LastPulse = now; mode = PlayStep();
            } else mode = @"throttled";
        } else if ([action isEqualToString:@"test"]) {
            // A distinct, unmistakable system vibration, only on explicit test.
            AudioServicesPlaySystemSound(kSystemSoundID_Vibrate);
            mode = @"systemVibration";
        } else {
            if (reply) reply(nil, @"Unknown haptic command");
            return;
        }
        if (reply) reply(@{@"ok":@YES,@"version":@2,@"supported":@(HardwareSupported()),@"mode":mode,@"action":action},nil);
    };
    if (NSThread.isMainThread) work(); else dispatch_async(dispatch_get_main_queue(), work);
}
@interface JoaninhaHapticHandlerV2 : NSObject<WKScriptMessageHandlerWithReply>
@end
@implementation JoaninhaHapticHandlerV2
- (void)userContentController:(WKUserContentController *)controller
     didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(HapticReply)reply {
    HandleJoaninhaHaptic(message,reply);
}
@end
static JoaninhaHapticHandlerV2 *DirectHandler;
static void RegisterDirect(WKUserContentController *controller, WKContentWorld *world) {
    if (!controller || !PreviousRegister || objc_getAssociatedObject(controller,&RegisteredKey)) return;
    if (!DirectHandler) DirectHandler = [JoaninhaHapticHandlerV2 new];
    PreviousRegister(controller,@selector(addScriptMessageHandlerWithReply:contentWorld:name:),
                      DirectHandler,world ?: WKContentWorld.pageWorld,HandlerName);
    objc_setAssociatedObject(controller,&RegisteredKey,@YES,OBJC_ASSOCIATION_RETAIN_NONATOMIC);
}
static void RegisterHook(id self,SEL cmd,id<WKScriptMessageHandlerWithReply> handler,WKContentWorld *world,NSString *name) {
    PreviousRegister(self,cmd,handler,world,name);
    if ([name isEqualToString:@"nativeRuntime"]) RegisterDirect(self,world);
}
static void LegacyHook(id self,SEL cmd,WKUserContentController *controller,WKScriptMessage *message,HapticReply reply) {
    if ([message.name isEqualToString:@"nativeRuntime"] &&
        [message.body isKindOfClass:NSDictionary.class] &&
        [message.body[@"op"] isEqual:@"joaninhaHaptic"]) {
        HandleJoaninhaHaptic(message,reply);return;
    }
    if (PreviousRuntime) PreviousRuntime(self,cmd,controller,message,reply);
}
static void InstallHooks(void) {
    if (!PreviousRegister) {
        Method m = class_getInstanceMethod(WKUserContentController.class,@selector(addScriptMessageHandlerWithReply:contentWorld:name:));
        if (m) {
            PreviousRegister = (RegisterHandler)method_getImplementation(m);
            method_setImplementation(m,(IMP)RegisterHook);
        }
    }
    if (!PreviousRuntime) {
        Class cls = objc_lookUpClass("JoaninhaController");
        Method m = cls ? class_getInstanceMethod(cls,@selector(userContentController:didReceiveScriptMessage:replyHandler:)) : NULL;
        if (m) {
            PreviousRuntime = (RuntimeHandler)method_getImplementation(m);
            method_setImplementation(m,(IMP)LegacyHook);
        }
    }
}
static void FindController(UIViewController *controller) {
    if (!controller) return;
    if ([controller isKindOfClass:NSClassFromString(@"JoaninhaController")] &&
        [controller respondsToSelector:NSSelectorFromString(@"webView")]) {
        WKWebView *web = [controller valueForKey:@"webView"];
        if ([web isKindOfClass:WKWebView.class]) RegisterDirect(web.configuration.userContentController,WKContentWorld.pageWorld);
    }
    for (UIViewController *child in controller.childViewControllers) FindController(child);
    if (controller.presentedViewController) FindController(controller.presentedViewController);
}
static void FindExistingWebView(void) {
    InstallHooks();
    for (UIWindow *window in UIApplication.sharedApplication.windows) FindController(window.rootViewController);
}
__attribute__((constructor)) static void Begin(void) {
    // Hook the registration itself, before the app creates its WebView.
    InstallHooks();
    dispatch_async(dispatch_get_main_queue(), ^{
        FindExistingWebView();
        [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidBecomeActiveNotification
            object:nil queue:NSOperationQueue.mainQueue usingBlock:^(__unused NSNotification *note) { FindExistingWebView(); }];
        [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationWillResignActiveNotification
            object:nil queue:NSOperationQueue.mainQueue usingBlock:^(__unused NSNotification *note) {
                Impact=nil; LastPulse=0; LastPlayer=nil; EngineRunning=NO; [Engine stopWithCompletionHandler:nil];
            }];
        // Fallback in case the root view controller is attached after launch.
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW,500*NSEC_PER_MSEC),dispatch_get_main_queue(),^{FindExistingWebView();});
    });
}
