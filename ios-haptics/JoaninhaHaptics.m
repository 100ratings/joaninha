// A deliberately small native adapter. No replacement of app controller logic.
#import <Foundation/Foundation.h>
#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>
#import <objc/runtime.h>

typedef void (^HapticReply)(id _Nullable result, NSString * _Nullable errorMessage);
typedef void (*RuntimeHandler)(id, SEL, WKUserContentController *, WKScriptMessage *, HapticReply);
static RuntimeHandler OriginalRuntimeHandler;
static UIImpactFeedbackGenerator *Generator;
static NSTimeInterval LastPulse;

static void RespondToHaptic(WKScriptMessage *message, NSDictionary *body, HapticReply reply) {
    void (^work)(void) = ^{
        WKFrameInfo *frame = message.frameInfo;
        if (!frame.isMainFrame ||
            !(frame.request.URL.isFileURL || [frame.securityOrigin.protocol isEqualToString:@"file"])) {
            if (reply) reply(nil, @"Invalid source");
            return;
        }
        NSString *action = [body[@"action"] isKindOfClass:NSString.class] ? body[@"action"] : @"";
        if ([action isEqualToString:@"stop"]) {
            Generator = nil;
            LastPulse = 0;
        } else if (UIApplication.sharedApplication.applicationState == UIApplicationStateActive) {
            if ([action isEqualToString:@"prepare"]) {
                Generator = [[UIImpactFeedbackGenerator alloc] initWithStyle:UIImpactFeedbackStyleSoft];
                [Generator prepare];
                LastPulse = 0;
            } else if ([action isEqualToString:@"step"] && Generator) {
                NSTimeInterval now = NSProcessInfo.processInfo.systemUptime;
                if (now - LastPulse >= 0.10) {
                    [Generator impactOccurredWithIntensity:0.23];
                    LastPulse = now;
                    [Generator prepare];
                }
            }
        }
        if (reply) reply(@{@"ok": @YES}, nil);
    };
    if (NSThread.isMainThread) work();
    else dispatch_async(dispatch_get_main_queue(), work);
}

static void HapticRuntimeHandler(id self, SEL command, WKUserContentController *controller,
                                  WKScriptMessage *message, HapticReply reply) {
    if ([message.name isEqualToString:@"nativeRuntime"] &&
        [message.body isKindOfClass:NSDictionary.class] &&
        [message.body[@"op"] isEqual:@"joaninhaHaptic"]) {
        RespondToHaptic(message, message.body, reply);
        return;
    }
    if (OriginalRuntimeHandler)
        OriginalRuntimeHandler(self, command, controller, message, reply);
}
static void InstallHapticAdapter(void) {
    if (OriginalRuntimeHandler) return;
    Class cls = objc_lookUpClass("JoaninhaController");
    if (!cls) return;
    SEL selector = @selector(userContentController:didReceiveScriptMessage:replyHandler:);
    Method method = class_getInstanceMethod(cls, selector);
    if (!method) return;
    OriginalRuntimeHandler = (RuntimeHandler)method_getImplementation(method);
    method_setImplementation(method, (IMP)HapticRuntimeHandler);
}
__attribute__((constructor)) static void BeginHapticAdapter(void) {
    dispatch_async(dispatch_get_main_queue(), ^{
        InstallHapticAdapter();
        [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationDidBecomeActiveNotification
                 object:nil queue:NSOperationQueue.mainQueue usingBlock:^(__unused NSNotification *note) {
            InstallHapticAdapter();
        }];
        [NSNotificationCenter.defaultCenter addObserverForName:UIApplicationWillResignActiveNotification
                 object:nil queue:NSOperationQueue.mainQueue usingBlock:^(__unused NSNotification *note) {
            Generator = nil;
            LastPulse = 0;
        }];
    });
}
