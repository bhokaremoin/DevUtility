#import "AppDelegate.h"

#import <React/RCTBundleURLProvider.h>
#import "DevUtility-Swift.h"

@implementation AppDelegate

// MARK: - E2E

// Only the E2E build honors the --e2e-* flags, so a stray flag can never wipe a user's data.
- (BOOL)isE2EFlagSet:(NSString *)flag
{
#if E2E_BUILD
  return [[[NSProcessInfo processInfo] arguments] containsObject:flag];
#else
  return NO;
#endif
}

/// The value of `--flag=value`, or nil.
- (NSString *)valueOfE2EFlag:(NSString *)flag
{
#if E2E_BUILD
  NSString *prefix = [flag stringByAppendingString:@"="];
  for (NSString *argument in [[NSProcessInfo processInfo] arguments]) {
    if ([argument hasPrefix:prefix]) {
      return [argument substringFromIndex:prefix.length];
    }
  }
#endif
  return nil;
}

- (BOOL)isE2EResetRequested
{
  return [self isE2EFlagSet:@"--e2e-reset"];
}

// MARK: - Onboarding

static NSString *const HasShownTodoOnboardingKey = @"hasShownTodoOnboarding";

// The first launch after the update that added Todo opens Settings once, because Todo takes ⌃⌥T from
// every other app and can be changed there; later launches open nothing. An update that adds another
// shortcut needs a new key here.
- (void)showTodoOnboardingIfNeeded
{
  NSUserDefaults *defaults = [NSUserDefaults standardUserDefaults];
  if ([self isE2EFlagSet:@"--e2e-skip-onboarding"] || [defaults boolForKey:HasShownTodoOnboardingKey]) {
    return;
  }
  [[SettingsWindowController shared] showWithOpenedFromToolId:nil];
  [defaults setBool:YES forKey:HasShownTodoOnboardingKey];
}

// MARK: - Lifecycle

- (void)applicationDidFinishLaunching:(NSNotification *)notification
{
  NSDictionary *initialProperties = [self initialPropertiesOfEveryRoot];
  if ([self isE2EResetRequested]) {
    [GlobalShortcutModule resetShortcutsForE2E];
    [[NSUserDefaults standardUserDefaults] removeObjectForKey:HasShownTodoOnboardingKey];
    [SqliteModule deleteDatabaseForE2E];
  }
  if ([self isE2EFlagSet:@"--e2e-break-todo-database"]) {
    [SqliteModule breakDatabaseForE2E];
  }
  [GlobalShortcutModule clearNewShortcutsWhoseKeysAreTaken];

  // RCTAppDelegate starts the bridge and puts the first tool's root view in a default window.
  // That root moves into its tool panel; the other roots come from the same bridge.
  self.moduleName = [ToolPanels firstToolModuleName];
  self.initialProps = initialProperties;
  [super applicationDidFinishLaunching:notification];

  NSView *firstToolRootView = [self takeRootViewFromDefaultWindow];
  if (firstToolRootView == nil) {
    NSLog(@"[DevUtility] ERROR: No default window found after super init");
    return;
  }
  [[ToolPanels shared] setUpWithFirstToolRootView:firstToolRootView
                                     makeRootView:^NSView *(NSString *moduleName) {
    return [self.rootViewFactory viewWithModuleName:moduleName initialProperties:initialProperties];
  }];

  [[DevUtilityKeyController shared] setUp];

  NSView *settingsRootView = [self.rootViewFactory viewWithModuleName:@"Settings" initialProperties:initialProperties];
  [[SettingsWindowController shared] setUpWithRootView:settingsRootView];

  [self showTodoOnboardingIfNeeded];
}

- (NSDictionary *)initialPropertiesOfEveryRoot
{
  NSMutableDictionary *properties = [@{
    @"isE2EReset": @([self isE2EResetRequested]),
    // What the user calls this Mac.
    @"deviceName": [[NSHost currentHost] localizedName] ?: @"Mac",
  } mutableCopy];
  properties[@"e2eNow"] = [self valueOfE2EFlag:@"--e2e-now"];
  return properties;
}

- (NSView *)takeRootViewFromDefaultWindow
{
  for (NSWindow *window in [NSApp windows]) {
    if ([window isKindOfClass:[NSPanel class]] || window.contentView == nil) {
      continue;
    }
    NSView *rootView = window.contentView;
    window.contentView = [[NSView alloc] initWithFrame:NSZeroRect];
    [window setDelegate:nil];
    [window orderOut:nil];
    [window close];
    return rootView;
  }
  return nil;
}

// Keep the app alive even when all windows are closed — the status bar icon
// is the only persistent UI element.
- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender
{
  return NO;
}

// Opening the app again (for example from Finder) while nothing is visible opens the first tool.
- (BOOL)applicationShouldHandleReopen:(NSApplication *)sender hasVisibleWindows:(BOOL)flag
{
  if (!flag) {
    [[ToolPanels shared] showFirstTool];
  }
  return YES;
}

// MARK: - React Native Bundle

- (NSURL *)sourceURLForBridge:(RCTBridge *)bridge
{
  return [self bundleURL];
}

/// Returns the JS bundle URL: Metro dev server in DEBUG, bundled jsbundle in release.
- (NSURL *)bundleURL
{
#if DEBUG
  return [[RCTBundleURLProvider sharedSettings] jsBundleURLForBundleRoot:@"index"];
#else
  return [[NSBundle mainBundle] URLForResource:@"main" withExtension:@"jsbundle"];
#endif
}

- (BOOL)concurrentRootEnabled
{
#ifdef RN_FABRIC_ENABLED
  return true;
#else
  return false;
#endif
}

@end
