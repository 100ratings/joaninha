#import <Foundation/Foundation.h>
#import <CommonCrypto/CommonDigest.h>

static NSString *const RepoAPI = @"https://api.github.com/repos/100ratings/joaninha/";
static NSString *const RepoRaw = @"https://raw.githubusercontent.com/100ratings/joaninha/";
static NSString *const ActiveKey = @"joaninha.web.release";

static NSArray<NSString *> *RequiredFiles(void) {
  return @[@"chat-test-gpt-2-diag.js", @"chat-test-gpt-2-listas/aleatorias.txt", @"chat-test-gpt-2-listas/animais.txt", @"chat-test-gpt-2-listas/animaisaleatorios.txt", @"chat-test-gpt-2-listas/aura.txt", @"chat-test-gpt-2-listas/celebridades.txt", @"chat-test-gpt-2-listas/celebridadesaleatorias.txt", @"chat-test-gpt-2-listas/cervejas.txt", @"chat-test-gpt-2-listas/contatoespiritual.txt", @"chat-test-gpt-2-listas/familiareszoologicos.txt", @"chat-test-gpt-2-listas/filmes.txt", @"chat-test-gpt-2-listas/hobbies.txt", @"chat-test-gpt-2-listas/insetos.txt", @"chat-test-gpt-2-listas/musicas.txt", @"chat-test-gpt-2-listas/nomesfemininosbebes.txt", @"chat-test-gpt-2-listas/nomesmasculinosbebes.txt", @"chat-test-gpt-2-listas/pareidolia.txt", @"chat-test-gpt-2-listas/perguntas.txt", @"chat-test-gpt-2-listas/personalizada2.txt", @"chat-test-gpt-2-listas/personalizada3.txt", @"chat-test-gpt-2-listas/pontosturisticos.txt", @"icon-192.png", @"icon-512.png", @"index-version.json", @"index.html", @"joaninha-list-manager.js", @"joaninha-palavras-ptbr.txt", @"joaninha-palavras.js", @"joaninha-work-config.js", @"manifest.webmanifest", @"sw.js"];
}
static BOOL Matches(NSString *value, NSString *pattern) {
  if (![value isKindOfClass:NSString.class]) return NO;
  return [value rangeOfString:pattern options:NSRegularExpressionSearch].location != NSNotFound;
}
static BOOL IsVersion(NSString *value) { return Matches(value, @"^[1-9][0-9]{0,8}$"); }
static NSString *VersionString(id value) {
  if (![value isKindOfClass:NSNumber.class] || CFGetTypeID((__bridge CFTypeRef)value)==CFBooleanGetTypeID()) return nil;
  NSString *v = [value stringValue]; return IsVersion(v) ? v : nil;
}
static NSNumber *VersionNumber(NSString *value) { return @([value longLongValue]); }
static BOOL IsSHA(NSString *value) { return Matches(value, @"^[0-9a-f]{40}$"); }
static NSComparisonResult CompareVersion(NSString *a, NSString *b) {
  return [VersionNumber(a) compare:VersionNumber(b)];
}
static NSError *Failure(NSString *reason) {
  return [NSError errorWithDomain:@"JoaninhaUpdates" code:1 userInfo:@{NSLocalizedDescriptionKey:reason}];
}
static NSDictionary *ReadDictionary(NSData *data) {
  if (!data) return nil;
  id result = [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
  return [result isKindOfClass:NSDictionary.class] ? result : nil;
}
static NSString *VersionAt(NSURL *root) {
  NSString *value = VersionString(ReadDictionary([NSData dataWithContentsOfURL:[root URLByAppendingPathComponent:@"index-version.json"]])[@"version"]);
  return IsVersion(value) ? value : nil;
}
static BOOL ValidWebRoot(NSURL *root) {
  NSString *version = VersionAt(root);
  if (!version) return NO;
  NSString *html = [NSString stringWithContentsOfURL:[root URLByAppendingPathComponent:@"index.html"] encoding:NSUTF8StringEncoding error:NULL];
  NSString *pattern = [NSString stringWithFormat:@"const GPT_TEST_VERSION\\s*=\\s*%@\\s*;",version];
  if (!Matches(html,pattern)) return NO;
  for (NSString *path in RequiredFiles()) {
    BOOL directory = NO;
    if (![NSFileManager.defaultManager fileExistsAtPath:[root URLByAppendingPathComponent:path].path isDirectory:&directory] || directory) return NO;
  }
  return YES;
}
static NSString *GitBlobSHA(NSData *data) {
  NSString *prefix = [NSString stringWithFormat:@"blob %lu", (unsigned long)data.length];
  NSMutableData *input = [NSMutableData dataWithData:[prefix dataUsingEncoding:NSUTF8StringEncoding]];
  unsigned char zero = 0;
  [input appendBytes:&zero length:1]; [input appendData:data];
  unsigned char digest[CC_SHA1_DIGEST_LENGTH];
  CC_SHA1(input.bytes, (CC_LONG)input.length, digest);
  NSMutableString *hex = [NSMutableString stringWithCapacity:40];
  for (int i=0;i<CC_SHA1_DIGEST_LENGTH;i++) [hex appendFormat:@"%02x", digest[i]];
  return hex;
}
static BOOL WebPath(NSString *path) {
  if (![path isKindOfClass:NSString.class] || path.length > 512 || path.length == 0 || [path hasPrefix:@"/"] ||
      [path containsString:@"\\"] || [path containsString:@"\n"]) return NO;
  for (NSString *part in path.pathComponents) if ([part hasPrefix:@"."]) return NO;
  if ([path containsString:@"/"]) return Matches(path, @"^chat-test-gpt-2-listas/[a-z0-9]+\\.txt$");
  if ([path.pathExtension.lowercaseString isEqualToString:@"html"]) return [path isEqualToString:@"index.html"];
  return [@[@"css",@"js",@"mjs",@"txt",@"json",@"webmanifest",@"png",@"svg",@"jpg",@"jpeg",@"webp",@"gif",@"ico",@"woff",@"woff2",@"ttf",@"otf",@"mp3",@"wav",@"m4a",@"ogg",@"mp4",@"webm",@"wasm"] containsObject:path.pathExtension.lowercaseString];
}
static NSString *AdaptHTML(NSString *source) {
  if (!source) return nil;
  // Changes are limited to native file URLs and the local worker protocol.
  NSString *html = [source stringByReplacingOccurrencesOfString:@"navigator.serviceWorker" withString:@"window.__joaninhaNativeWorker"];
  html = [html stringByReplacingOccurrencesOfString:@"'serviceWorker' in navigator" withString:@"!!window.__joaninhaNativeWorker"];
  html = [html stringByReplacingOccurrencesOfString:@"location.protocol==='file:'||" withString:@""];
  html = [html stringByReplacingOccurrencesOfString:@"location.replace(url.href);" withString:@"await window.__joaninhaNativeReload();"];
  return html;
}
static NSURL *RawURL(NSString *commit, NSString *path) {
  NSMutableArray *encoded = [NSMutableArray array];
  NSCharacterSet *safe = [NSCharacterSet characterSetWithCharactersInString:@"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._~"];
  for (NSString *component in path.pathComponents)
    [encoded addObject:[component stringByAddingPercentEncodingWithAllowedCharacters:safe]];
  return [NSURL URLWithString:[NSString stringWithFormat:@"%@%@/%@", RepoRaw, commit, [encoded componentsJoinedByString:@"/"]]];
}

@interface NativeUpdateStore : NSObject
@property(nonatomic, strong, readonly) NSURL *root;
@property(nonatomic, strong, readonly) NSString *version;
- (NSDictionary *)check:(BOOL)manual error:(NSError **)error;
- (NSDictionary *)stage:(NSString *)requested error:(NSError **)error;
- (NSDictionary *)activate:(NSString *)requested error:(NSError **)error;
- (NSDictionary *)preview:(NSString *)requested error:(NSError **)error;
- (NSDictionary *)status;
- (NSData *)get:(NSURL *)url limit:(NSUInteger)limit error:(NSError **)error;
@end

@interface NativeUpdateStore ()
@property(nonatomic, strong, readwrite) NSURL *root;
@property(nonatomic, strong, readwrite) NSString *version;
@property(nonatomic, strong) NSURL *bundleRoot;
@property(nonatomic, strong) NSURL *supportRoot;
@property(nonatomic, strong) NSURLSession *session;
@property(nonatomic, strong) NSDictionary *candidate;
@property(nonatomic, strong) NSDictionary *staged;
@property(nonatomic, strong) NSDictionary *cachedCheck;
@property(nonatomic, strong) NSError *cachedError;
@property(nonatomic) BOOL checked;
@end

@implementation NativeUpdateStore
- (instancetype)init {
  self = [super init];
  if (!self) return nil;
  self.bundleRoot = [NSBundle.mainBundle.resourceURL URLByAppendingPathComponent:@"web" isDirectory:YES];
  self.root = self.bundleRoot;
  self.version = VersionAt(self.bundleRoot) ?: @"163";
  NSURL *support = [NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject;
  self.supportRoot = [support URLByAppendingPathComponent:@"JoaninhaWeb" isDirectory:YES];
  [NSFileManager.defaultManager createDirectoryAtURL:self.supportRoot withIntermediateDirectories:YES attributes:nil error:NULL];
  [self.supportRoot setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:NULL];
  NSDictionary *record = [NSUserDefaults.standardUserDefaults dictionaryForKey:ActiveKey];
  for (id value in @[record[@"active"] ?: @{}, record[@"previous"] ?: @{}]) {
    if (![value isKindOfClass:NSDictionary.class]) continue;
    NSString *sha = value[@"commit"], *version = value[@"version"];
    if (!IsSHA(sha) || !IsVersion(version) || CompareVersion(version,self.version)==NSOrderedAscending) continue;
    NSURL *dir = [self.supportRoot URLByAppendingPathComponent:sha isDirectory:YES];
    if (ValidWebRoot(dir) && [VersionAt(dir) isEqualToString:version]) { self.root = dir; self.version = version; break; }
  }
  NSURLSessionConfiguration *cfg = NSURLSessionConfiguration.ephemeralSessionConfiguration;
  cfg.requestCachePolicy = NSURLRequestReloadIgnoringLocalCacheData;
  cfg.timeoutIntervalForRequest = 10;
  cfg.timeoutIntervalForResource = 20;
  cfg.HTTPAdditionalHeaders = @{@"User-Agent":@"Joaninha-iOS-Updater", @"Accept":@"*/*", @"Cache-Control":@"no-cache"};
  self.session = [NSURLSession sessionWithConfiguration:cfg];
  return self;
}
- (NSData *)get:(NSURL *)url limit:(NSUInteger)limit error:(NSError **)error {
  NSString *host = url.host.lowercaseString;
  if (![url.scheme isEqualToString:@"https"] || !([@[@"api.github.com",@"raw.githubusercontent.com"] containsObject:host] || [url.absoluteString isEqualToString:@"https://11z.co/_w/5156/selection"])) {
    if (error) *error = Failure(@"Origem de atualização inválida"); return nil;
  }
  NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url cachePolicy:NSURLRequestReloadIgnoringLocalCacheData timeoutInterval:10];
  if ([host isEqualToString:@"api.github.com"]) [request setValue:@"application/vnd.github+json" forHTTPHeaderField:@"Accept"];
  dispatch_semaphore_t semaphore = dispatch_semaphore_create(0);
  __block NSData *bytes = nil; __block NSError *failure = nil;
  NSURLSessionDataTask *task = [self.session dataTaskWithRequest:request completionHandler:^(NSData *data, NSURLResponse *response, NSError *e) {
    NSHTTPURLResponse *http = [response isKindOfClass:NSHTTPURLResponse.class] ? (NSHTTPURLResponse *)response : nil;
    if (e) failure = e;
    else if (!http || http.statusCode != 200 || ![http.URL.host.lowercaseString isEqualToString:host] || ![http.URL.scheme isEqualToString:@"https"])
      failure = Failure(@"Servidor de atualização indisponível");
    else if (data.length > limit) failure = Failure(@"Arquivo excede o limite de segurança");
    else bytes = data;
    dispatch_semaphore_signal(semaphore);
  }];
  [task resume];
  if (dispatch_semaphore_wait(semaphore, dispatch_time(DISPATCH_TIME_NOW, 22 * NSEC_PER_SEC)) != 0) {
    [task cancel]; if (error) *error = Failure(@"Tempo limite excedido"); return nil;
  }
  if (!bytes && error) *error = failure ?: Failure(@"Resposta inválida");
  return bytes;
}
- (NSDictionary *)api:(NSString *)path error:(NSError **)error {
  NSDictionary *json = ReadDictionary([self get:[NSURL URLWithString:[RepoAPI stringByAppendingString:path]] limit:4*1024*1024 error:error]);
  if (!json && error && !*error) *error = Failure(@"Resposta inválida do GitHub");
  return json;
}
- (NSDictionary *)check:(BOOL)manual error:(NSError **)error {
  if (self.checked && !manual) {
    if (error) *error = self.cachedError;
    return self.cachedCheck;
  }
  self.checked = YES;
  self.candidate = nil;
  self.cachedCheck = nil;
  self.cachedError = nil;
  NSError *failure = nil;
  NSDictionary *head = [self api:@"git/ref/heads/main" error:&failure];
  id object = head[@"object"];
  NSString *sha = [object isKindOfClass:NSDictionary.class] ? object[@"sha"] : nil;
  if (!IsSHA(sha)) { if (!failure) failure = Failure(@"Revisão inválida"); }
  NSString *remote = nil;
  if (!failure) {
    NSDictionary *metadata = ReadDictionary([self get:RawURL(sha,@"index-version.json") limit:65536 error:&failure]);
    remote = VersionString(metadata[@"version"]);
    if (!IsVersion(remote) && !failure) failure = Failure(@"Versão inválida");
  }
  if (failure) { self.cachedError = failure; if (error) *error = failure; return nil; }
  if (CompareVersion(remote,self.version)==NSOrderedDescending) self.candidate = @{@"commit":sha,@"version":remote};
  self.cachedCheck = @{@"version":VersionNumber(remote),@"current":VersionNumber(self.version)};
  return self.cachedCheck;
}
- (NSDictionary *)status {
  return @{@"ready":@(ValidWebRoot(self.root)),@"version":VersionNumber(self.version),@"stagingProtocol":@2};
}
- (NSDictionary *)preview:(NSString *)requested error:(NSError **)error {
  NSString *commit = self.candidate[@"commit"], *version = self.candidate[@"version"];
  if (!IsSHA(commit) || ![version isEqualToString:requested]) {
    if (error) *error = Failure(@"Versão não verificada"); return nil;
  }
  NSData *data = [self get:RawURL(commit,@"index.html") limit:4*1024*1024 error:error];
  NSString *html = data ? [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding] : nil;
  if (!html) { if (error && !*error) *error = Failure(@"HTML indisponível"); return nil; }
  return @{@"text":html};
}
- (NSDictionary *)stage:(NSString *)requested error:(NSError **)error {
  NSString *commit = self.candidate[@"commit"], *version = self.candidate[@"version"];
  if (!IsSHA(commit) || !IsVersion(version) || ![version isEqualToString:requested] || CompareVersion(version,self.version)!=NSOrderedDescending) {
    if (error) *error = Failure(@"Nenhuma atualização disponível"); return nil;
  }
  NSURL *existing = [self.supportRoot URLByAppendingPathComponent:commit isDirectory:YES];
  if (ValidWebRoot(existing) && [VersionAt(existing) isEqualToString:version] &&
      [self.staged[@"commit"] isEqualToString:commit]) return @{@"ready":@YES,@"version":VersionNumber(version)};
  NSError *failure = nil;
  NSDictionary *gitCommit = [self api:[@"git/commits/" stringByAppendingString:commit] error:&failure];
  id tree = gitCommit[@"tree"];
  NSString *treeSHA = [tree isKindOfClass:NSDictionary.class] ? tree[@"sha"] : nil;
  if (!IsSHA(treeSHA)) { if (error) *error = failure ?: Failure(@"Revisão incompleta"); return nil; }
  NSDictionary *payload = [self api:[NSString stringWithFormat:@"git/trees/%@?recursive=1",treeSHA] error:&failure];
  NSArray *entries = payload[@"tree"];
  if (failure || ![entries isKindOfClass:NSArray.class] || [payload[@"truncated"] boolValue]) {
    if (error) *error = failure ?: Failure(@"Lista de arquivos incompleta"); return nil;
  }
  NSMutableArray<NSDictionary *> *files = [NSMutableArray array];
  NSMutableSet *paths = [NSMutableSet set]; NSUInteger total = 0;
  for (id item in entries) {
    if (![item isKindOfClass:NSDictionary.class] || ![item[@"type"] isEqual:@"blob"] || !WebPath(item[@"path"])) continue;
    NSString *path = item[@"path"], *sha = item[@"sha"], *mode = item[@"mode"];
    NSNumber *size = item[@"size"];
    if (!IsSHA(sha) || ![size isKindOfClass:NSNumber.class] || size.longLongValue < 0 || size.unsignedLongLongValue > 20*1024*1024 ||
        ![@[@"100644",@"100755"] containsObject:mode] || [paths containsObject:path]) {
      if (error) *error = Failure(@"Arquivo inseguro na revisão"); return nil;
    }
    total += size.unsignedIntegerValue;
    if (total > 60*1024*1024 || files.count >= 1000) { if (error) *error = Failure(@"Atualização muito grande"); return nil; }
    [paths addObject:path]; [files addObject:item];
  }
  for (NSString *path in RequiredFiles()) if (![paths containsObject:path]) {
    if (error) *error = Failure(@"Atualização incompleta"); return nil;
  }
  NSFileManager *fm = NSFileManager.defaultManager;
  NSURL *stage = [self.supportRoot URLByAppendingPathComponent:[@".stage-" stringByAppendingString:NSUUID.UUID.UUIDString] isDirectory:YES];
  if (![fm createDirectoryAtURL:stage withIntermediateDirectories:YES attributes:nil error:&failure]) {
    if (error) *error = failure; return nil;
  }
  NSLock *errorLock = [NSLock new];
  __block NSError *downloadFailure = nil;
  // Bounded parallel downloads keep the 60-second UI staging window practical.
  for (NSUInteger offset=0; offset<files.count; offset+=6) {
    dispatch_apply(MIN((NSUInteger)6,files.count-offset), dispatch_get_global_queue(QOS_CLASS_UTILITY,0), ^(size_t i) {
      NSDictionary *item = files[offset+i];
      NSString *path = item[@"path"];
      NSUInteger size = [item[@"size"] unsignedIntegerValue];
      NSError *local = nil;
      NSData *bytes = [self get:RawURL(commit,path) limit:size error:&local];
      if (!bytes || bytes.length != size || ![GitBlobSHA(bytes) isEqualToString:item[@"sha"]])
        local = local ?: Failure(@"Falha de integridade da atualização");
      if (!local) {
        NSURL *target = [stage URLByAppendingPathComponent:path];
        // Parent creation is idempotent; lock the shared directory creation.
        [errorLock lock];
        BOOL made = [fm createDirectoryAtURL:target.URLByDeletingLastPathComponent withIntermediateDirectories:YES attributes:nil error:&local];
        [errorLock unlock];
        if (!made || ![bytes writeToURL:target options:NSDataWritingAtomic error:&local])
          local = local ?: Failure(@"Falha ao salvar arquivo");
      }
      if (local) { [errorLock lock]; if (!downloadFailure) downloadFailure = local; [errorLock unlock]; }
    });
    if (downloadFailure) break;
  }
  if (downloadFailure) failure = downloadFailure;
  if (!failure && (!ValidWebRoot(stage) || ![VersionAt(stage) isEqualToString:version]))
    failure = Failure(@"Versão baixada incompleta");
  if (!failure) {
    NSURL *index = [stage URLByAppendingPathComponent:@"index.html"];
    NSString *html = AdaptHTML([NSString stringWithContentsOfURL:index encoding:NSUTF8StringEncoding error:&failure]);
    if (!html || ![html writeToURL:index atomically:YES encoding:NSUTF8StringEncoding error:&failure])
      failure = failure ?: Failure(@"Não foi possível preparar o aplicativo");
  }
  NSURL *release = [self.supportRoot URLByAppendingPathComponent:commit isDirectory:YES];
  if (!failure) {
    if ([fm fileExistsAtPath:release.path] && ![fm removeItemAtURL:release error:&failure]) {}
    if (!failure && ![fm moveItemAtURL:stage toURL:release error:&failure]) {}
  }
  if (failure) { [fm removeItemAtURL:stage error:NULL]; if (error) *error = failure; return nil; }

  self.staged = @{@"commit":commit,@"version":version};
  return @{@"ready":@YES,@"version":VersionNumber(version)};
}
- (NSDictionary *)activate:(NSString *)requested error:(NSError **)error {
  NSString *commit = self.staged[@"commit"], *version = self.staged[@"version"];
  NSURL *release = IsSHA(commit) ? [self.supportRoot URLByAppendingPathComponent:commit isDirectory:YES] : nil;
  if (!release || ![version isEqualToString:requested] || !ValidWebRoot(release) ||
      ![VersionAt(release) isEqualToString:version] || CompareVersion(version,self.version)!=NSOrderedDescending) {
    if (error) *error = Failure(@"Atualização ainda não preparada"); return nil;
  }
  NSFileManager *fm = NSFileManager.defaultManager;
  NSString *oldCommit = self.root.lastPathComponent;
  NSDictionary *previous = IsSHA(oldCommit) ? @{@"commit":oldCommit,@"version":self.version} : @{};
  NSDictionary *record = @{@"active":@{@"commit":commit,@"version":version},@"previous":previous};
  [NSUserDefaults.standardUserDefaults setObject:record forKey:ActiveKey];
  [NSUserDefaults.standardUserDefaults synchronize];
  self.root = release; self.version = version;
  self.cachedCheck = @{@"version":VersionNumber(version),@"current":VersionNumber(version)};
  self.candidate = nil; self.staged = nil; self.cachedError = nil; self.checked = YES;
  // Keep the last good download and the current release; the embedded copy is always available.
  for (NSURL *dir in [fm contentsOfDirectoryAtURL:self.supportRoot includingPropertiesForKeys:nil options:0 error:NULL]) {
    NSString *name = dir.lastPathComponent;
    if ((IsSHA(name) && ![name isEqualToString:commit] && ![name isEqualToString:oldCommit]) || [name hasPrefix:@".stage-"])
      [fm removeItemAtURL:dir error:NULL];
  }
  return @{@"ready":@YES,@"version":VersionNumber(version)};
}
@end



#import <UIKit/UIKit.h>
#import <WebKit/WebKit.h>

// Keep the real system keyboard, but omit WebKit's form-navigation toolbar.
// WKContentView delegates this UIResponder accessor to its owning WKWebView.
// A scoped subclass is sufficient; no private API or method swizzling needed.
@interface JoaninhaWebView : WKWebView
@end
@implementation JoaninhaWebView
- (UIView *)inputAccessoryView {
  return nil;
}
@end

@interface JoaninhaController : UIViewController <WKScriptMessageHandler, WKScriptMessageHandlerWithReply, WKNavigationDelegate>
@property(nonatomic, strong) WKWebView *webView;
@property(nonatomic, strong) NativeUpdateStore *updateStore;
@property(nonatomic, strong) dispatch_queue_t updateQueue;
@property(nonatomic, strong) NSURL *loadedRoot;
@property(nonatomic) BOOL lightTheme;
@end

@implementation JoaninhaController
- (void)viewDidLoad {
  [super viewDidLoad];
  self.view.backgroundColor = UIColor.blackColor;
  self.updateStore = [NativeUpdateStore new];
  self.updateQueue = dispatch_queue_create("com.demianmax.joaninha.update", DISPATCH_QUEUE_SERIAL);
  [self loadWeb];
}
- (void)loadWeb {
  if (self.webView) {
    [self.webView.configuration.userContentController removeScriptMessageHandlerForName:@"persist"];
    [self.webView.configuration.userContentController removeScriptMessageHandlerForName:@"nativeRuntime" contentWorld:WKContentWorld.pageWorld];
    [self.webView removeFromSuperview];
  }
  WKWebViewConfiguration *configuration = [WKWebViewConfiguration new];
  configuration.websiteDataStore = WKWebsiteDataStore.defaultDataStore;
  configuration.allowsInlineMediaPlayback = YES;
  configuration.defaultWebpagePreferences.preferredContentMode = WKContentModeMobile;
  NSURL *webRoot = self.updateStore.root;
  self.loadedRoot = webRoot;
  NSDictionary *saved = [NSUserDefaults.standardUserDefaults dictionaryForKey:@"joaninha.web.storage"] ?: @{};
  NSData *serialized = [NSJSONSerialization dataWithJSONObject:saved options:0 error:NULL];
  NSString *storageJSON = [[NSString alloc] initWithData:serialized encoding:NSUTF8StringEncoding] ?: @"{}";
  NSString *runtime = [NSString stringWithContentsOfURL:[NSBundle.mainBundle URLForResource:@"NativeBridge" withExtension:@"js"] encoding:NSUTF8StringEncoding error:NULL];
  NSString *bridge = [NSString stringWithFormat:@"window.__joaninhaSaved=%@;\n%@",storageJSON,runtime ?: @""];
  [configuration.userContentController addScriptMessageHandler:self name:@"persist"];
  [configuration.userContentController addScriptMessageHandlerWithReply:self contentWorld:WKContentWorld.pageWorld name:@"nativeRuntime"];
  [configuration.userContentController addUserScript:[[WKUserScript alloc] initWithSource:bridge injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:YES]];
  self.webView = [[JoaninhaWebView alloc] initWithFrame:self.view.bounds configuration:configuration];
  self.webView.navigationDelegate = self;
  self.webView.autoresizingMask = UIViewAutoresizingFlexibleWidth | UIViewAutoresizingFlexibleHeight;
  self.webView.opaque = NO;
  self.webView.backgroundColor = self.view.backgroundColor;
  self.webView.scrollView.backgroundColor = self.view.backgroundColor;
  self.webView.scrollView.contentInsetAdjustmentBehavior = UIScrollViewContentInsetAdjustmentNever;
  self.webView.scrollView.bounces = NO;
  self.webView.scrollView.showsVerticalScrollIndicator = NO;
  self.webView.scrollView.showsHorizontalScrollIndicator = NO;
  self.webView.allowsBackForwardNavigationGestures = NO;
  self.webView.alpha = 0;
  [self.view addSubview:self.webView];
  [self.webView loadFileURL:[webRoot URLByAppendingPathComponent:@"index.html"] allowingReadAccessToURL:webRoot];
}
- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
  // Let WebKit settle its full-screen safe area before the first visible frame.
  dispatch_after(dispatch_time(DISPATCH_TIME_NOW,35*NSEC_PER_MSEC),dispatch_get_main_queue(),^{
    if (self.webView==webView) webView.alpha=1;
  });
}
- (void)webView:(WKWebView *)webView didFailNavigation:(WKNavigation *)navigation withError:(NSError *)error { webView.alpha=1; }
- (void)webView:(WKWebView *)webView didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error { webView.alpha=1; }
- (UIStatusBarStyle)preferredStatusBarStyle { return self.lightTheme ? UIStatusBarStyleDarkContent : UIStatusBarStyleLightContent; }
- (BOOL)prefersStatusBarHidden { return NO; }
- (UIInterfaceOrientationMask)supportedInterfaceOrientations { return UIInterfaceOrientationMaskAllButUpsideDown; }
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message {
  if (message.frameInfo.isMainFrame && [message.name isEqualToString:@"persist"] && [message.body isKindOfClass:NSDictionary.class]) {
    NSMutableDictionary *clean = [NSMutableDictionary dictionary];
    [(NSDictionary *)message.body enumerateKeysAndObjectsUsingBlock:^(id key,id value,BOOL *stop) {
      if ([key isKindOfClass:NSString.class] && [value isKindOfClass:NSString.class]) clean[key]=value;
    }];
    [NSUserDefaults.standardUserDefaults setObject:clean forKey:@"joaninha.web.storage"];
  }
}
- (void)webView:(WKWebView *)webView decidePolicyForNavigationAction:(WKNavigationAction *)action decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
  NSURL *url=action.request.URL;
  NSString *root=[self.loadedRoot.path stringByAppendingString:@"/"];
  BOOL allowed=(url.isFileURL && [url.path hasPrefix:root]) || [url.absoluteString isEqualToString:@"about:blank"];
  decisionHandler(allowed?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);
}
- (void)userContentController:(WKUserContentController *)controller didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(void (^)(id,NSString *))replyHandler {
  if (!message.frameInfo.isMainFrame || ![message.name isEqualToString:@"nativeRuntime"] || ![message.body isKindOfClass:NSDictionary.class]) {
    replyHandler(nil,@"Solicitação inválida");return;
  }
  NSDictionary *body=message.body;
  NSString *op=body[@"op"];
  if (![op isKindOfClass:NSString.class]) {replyHandler(nil,@"Operação inválida");return;}
  if ([op isEqualToString:@"theme"]) {
    self.lightTheme=[body[@"light"] isKindOfClass:NSNumber.class] && [body[@"light"] boolValue];
    UIColor *color=self.lightTheme?UIColor.whiteColor:UIColor.blackColor;
    self.view.backgroundColor=color; self.webView.backgroundColor=color; self.webView.scrollView.backgroundColor=color;
    [self setNeedsStatusBarAppearanceUpdate];replyHandler(@{},nil);return;
  }
  NSURL *localRoot=self.loadedRoot;
  if ([op isEqualToString:@"read"]) {
    NSString *path=body[@"path"];
    if (!WebPath(path)) {replyHandler(nil,@"Arquivo inválido");return;}
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
      NSURL *url=[localRoot URLByAppendingPathComponent:path];
      NSData *data=[NSData dataWithContentsOfURL:url];
      NSString *content=(data&&data.length<=8*1024*1024)?[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding]:nil;
      dispatch_async(dispatch_get_main_queue(),^{
        if (!content) {replyHandler(nil,@"Arquivo indisponível");return;}
        NSString *mime=[path.pathExtension isEqualToString:@"json"]?@"application/json":@"text/plain; charset=utf-8";
        replyHandler(@{@"text":content,@"mime":mime},nil);
      });
    });
    return;
  }
  if ([op isEqualToString:@"inject"]) {
    // Preserve the app's existing one-request on-demand integration. No polling.
    dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
      NSError *error=nil;
      NSData *data=[self.updateStore get:[NSURL URLWithString:@"https://11z.co/_w/5156/selection"] limit:256*1024 error:&error];
      NSString *content=data?[[NSString alloc]initWithData:data encoding:NSUTF8StringEncoding]:nil;
      dispatch_async(dispatch_get_main_queue(),^{if(content)replyHandler(@{@"text":content},nil);else replyHandler(nil,error.localizedDescription?:@"Inject indisponível");});
    });
    return;
  }
  NSString *version=VersionString(body[@"version"]);
  BOOL manual=[body[@"manual"] isKindOfClass:NSNumber.class] && [body[@"manual"] boolValue];
  dispatch_async(self.updateQueue,^{
    NSError *error=nil; NSDictionary *result=nil;
    BOOL reload=NO;
    if ([op isEqualToString:@"status"]) result=[self.updateStore status];
    else if ([op isEqualToString:@"check"]) result=[self.updateStore check:manual error:&error];
    else if ([op isEqualToString:@"preview"]) result=[self.updateStore preview:version error:&error];
    else if ([op isEqualToString:@"stage"]) result=[self.updateStore stage:version error:&error];
    else if ([op isEqualToString:@"activate"]) result=[self.updateStore activate:version error:&error];
    else if ([op isEqualToString:@"reload"]) {
      reload=![localRoot isEqual:self.updateStore.root];result=@{@"reloaded":@(reload)};
    }else error=Failure(@"Operação inválida");
    dispatch_async(dispatch_get_main_queue(),^{
      if (!result) {replyHandler(nil,error.localizedDescription?:@"Operação indisponível");return;}
      replyHandler(result,nil);
      if (reload) dispatch_after(dispatch_time(DISPATCH_TIME_NOW,NSEC_PER_MSEC*100),dispatch_get_main_queue(),^{[self loadWeb];});
    });
  });
}
@end

@interface AppDelegate : UIResponder <UIApplicationDelegate>
@property(nonatomic,strong) UIWindow *window;
@end
@implementation AppDelegate
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)options {
  self.window=[[UIWindow alloc]initWithFrame:UIScreen.mainScreen.bounds];
  self.window.backgroundColor=UIColor.blackColor;
  self.window.rootViewController=[JoaninhaController new];
  [self.window makeKeyAndVisible];
  return YES;
}
@end
int main(int argc,char *argv[]) {
  @autoreleasepool{return UIApplicationMain(argc,argv,nil,NSStringFromClass(AppDelegate.class));}
}
