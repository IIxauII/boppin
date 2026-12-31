// Balanced by measured macOS CI durations so the 3 shards finish together alongside `snapshots` (4 of 5 macOS slots).
export const IOS_UI_TEST_SHARDS: readonly (readonly string[])[] = [
  [
    "testAPasteAddressOnTheFirstOpen",
    "testAPasteAddressOverABopPage",
    "testAPastesWaitAndItsGiveUpAt10s",
    "testARefusalAboveThePasteBox",
    "testHowToShareInEnglish",
    "testHowToShareOpensSlide1",
    "testLinksFromOtherMusicAppsInGerman",
    "testTheAddressOfABopPageIsNeverAutoOpened",
    "testTheAddressOfTheMusicAppPickerDuringAClaimedLinksWait",
    "testTheAddressOfTheMusicAppPickerOnTheFirstOpen",
    "testTheFirstOpenSlidesInEnglish",
    "testTheShareCardWhenTheBoppinAppDidNotOpen",
    "testTheStandInServesTheSavedAnswers",
  ],
  [
    "testAClaimedLinkOpenedWarmLandsOnTheBopPage",
    "testAClaimedLinkWithNoConnectionEndsOnTheFirstScreen",
    "testARefusalOnTheShareCard",
    "testAnUnknownMusicAppAndMoreAppsOpen",
    "testLinksFromOtherMusicAppsInEnglish",
    "testTheAddressOfTheMusicAppPickerOverABopPage",
    "testTheBopPagesShareSheetNamesTheSong",
    "testTheMakersBopPage",
    "testThePasteBoxWithSuggestions",
    "testTheReceiversBopPageThroughAClaimedLink",
    "testTheShareCardInGerman",
    "testTheStoreListingsScreensInEnglish",
  ],
  [
    "testAClaimedLinkToAMissingBopEndsOnTheFirstScreen",
    "testAClaimedLinksWait",
    "testAClaimedLinksWaitWithASavedMusicAppGivesUpAt10s",
    "testAPasteAddressOverSettingsAndHowToShare",
    "testAPasteAddressOverThePasteScreen",
    "testAPickedSuggestionsWaitShowsItsCoverOnTheRecord",
    "testHowToShareInGerman",
    "testSettingsSetsAndClearsTheSavedMusicApp",
    "testTheFirstOpenSlidesInGerman",
    "testThePasteBoxEmpty",
    "testTheShareCardOfOpenInMyMusicAppWaitingThenGivingUp",
    "testTheShareCardWaitingThenGivingUp",
    "testTheStoreListingsScreensInGerman",
  ],
];

export function extractSwiftTestMethods(source: string): string[] {
  const withoutComments = source.replaceAll(/\/\*[\s\S]*?\*\//gu, "").replaceAll(/\/\/.*$/gmu, "");
  const tests: string[] = [];
  for (const line of withoutComments.split("\n")) {
    if (/\b(?:file)?private\b|\b(?:static|class)\s+func\b/u.test(line)) continue;
    const match = /\bfunc\s+(test[A-Za-z0-9_]+)\s*\(\s*\)/u.exec(line);
    if (match?.[1] !== undefined) tests.push(match[1]);
  }
  return tests;
}

export function onlyTestingArgs(
  shard: number,
  screensTestsSource: string,
  shards: readonly (readonly string[])[] = IOS_UI_TEST_SHARDS,
): string[] {
  if (!Number.isInteger(shard) || shard < 1 || shard > shards.length) {
    throw new Error(`Invalid iOS UI test shard ${String(shard)}: expected an integer between 1 and ${shards.length}`);
  }
  const declared = new Set(extractSwiftTestMethods(screensTestsSource));
  const selected = shards[shard - 1] ?? [];
  const missing = selected.filter((test) => !declared.has(test));
  if (missing.length > 0) {
    throw new Error(`ios/UITests/ScreensTests.swift has no ${missing.join(", ")} (named by shard ${shard})`);
  }
  return selected.map((test) => `-only-testing:UITests/ScreensTests/${test}`);
}
