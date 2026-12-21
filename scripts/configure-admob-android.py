#!/usr/bin/env python3
"""Configure the ShamSoft AI Android wrapper for Google Mobile Ads Next-Gen.

This script is executed only by the isolated Android APK build workflow.
"""
from pathlib import Path
import re
import sys

APP_ID = "ca-app-pub-7903231265982991~1511464469"
# Google's official Android banner test unit. Keep live traffic disabled until
# the publisher completes account review and payment verification; never send
# production requests during integration smoke tests.
#
# # the AdMob app review and payment profile are complete.
BANNER_UNIT_ID = "ca-app-pub-3940256099942544/9214589741"
SDK_COORDINATE = "com.google.android.libraries.ads.mobile.sdk:ads-mobile-sdk:1.7.0"

def require(condition, message):
    if not condition:
        raise SystemExit(message)

root = Path(".")
variables = root / "android/variables.gradle"
require(variables.is_file(), "Capacitor variables.gradle was not generated.")
text = variables.read_text()
text2, min_count = re.subn(r"minSdkVersion\s*=\s*\d+", "minSdkVersion = 24", text, count=1)
require(min_count == 1, "Could not safely set minSdkVersion to 24.")
text3, compile_count = re.subn(r"compileSdkVersion\s*=\s*\d+", "compileSdkVersion = 35", text2, count=1)
require(compile_count == 1, "Could not safely set compileSdkVersion to 35.")
variables.write_text(text3)

gradle = root / "android/app/build.gradle"
require(gradle.is_file(), "Android app build.gradle was not generated.")
g = gradle.read_text()
if SDK_COORDINATE not in g:
    match = re.search(r"dependencies\s*\{", g)
    require(match is not None, "Could not find app dependencies block.")
    g = g[:match.end()] + "\n    implementation '" + SDK_COORDINATE + "'" + g[match.end():]
if "configurations.configureEach" not in g:
    g += """

// GMA Next-Gen replaces the legacy Google Mobile Ads SDK.
configurations.configureEach {
    exclude group: 'com.google.android.gms', module: 'play-services-ads'
    exclude group: 'com.google.android.gms', module: 'play-services-ads-lite'
}
"""
gradle.write_text(g)

manifest = root / "android/app/src/main/AndroidManifest.xml"
require(manifest.is_file(), "AndroidManifest.xml was not generated.")
xml = manifest.read_text()
if 'com.google.android.gms.ads.APPLICATION_ID' not in xml:
    metadata = (
        '\n        <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" '
        f'android:value="{APP_ID}" />'
    )
    xml2, count = re.subn(r"(<application\b[^>]*>)", r"\1" + metadata, xml, count=1)
    require(count == 1, "Could not add the AdMob application ID to AndroidManifest.xml.")
    xml = xml2
manifest.write_text(xml)

java_root = root / "android/app/src/main/java"
main_activity = next(java_root.rglob("MainActivity.java"), None)
require(main_activity is not None, "Capacitor MainActivity.java was not generated.")
source = main_activity.read_text()

imports = [
    "import android.graphics.Rect;",
    "import android.util.Log;",
    "import android.view.Gravity;",
    "import android.view.View;",
    "import android.view.ViewGroup;",
    "import android.view.ViewTreeObserver;",
    "import android.webkit.WebView;",
    "import android.widget.FrameLayout;",
    "import com.google.android.libraries.ads.mobile.sdk.MobileAds;",
    "import com.google.android.libraries.ads.mobile.sdk.initialization.InitializationConfig;",
    "import com.google.android.libraries.ads.mobile.sdk.banner.AdSize;",
    "import com.google.android.libraries.ads.mobile.sdk.banner.AdView;",
    "import com.google.android.libraries.ads.mobile.sdk.banner.BannerAd;",
    "import com.google.android.libraries.ads.mobile.sdk.banner.BannerAdRequest;",
    "import com.google.android.libraries.ads.mobile.sdk.common.AdLoadCallback;",
    "import com.google.android.libraries.ads.mobile.sdk.common.LoadAdError;",
]
for item in imports:
    if item not in source:
        source = source.replace("import com.getcapacitor.BridgeActivity;", "import com.getcapacitor.BridgeActivity;\n" + item, 1)

require("public class MainActivity extends BridgeActivity {" in source,
        "Unexpected MainActivity class declaration; refusing unsafe patch.")

if "private void initializeShamSoftAds()" not in source:
    methods = r'''
    private static final String SHAMSOFT_AD_TAG = "ShamSoftAds";
    private static final String SHAMSOFT_BANNER_UNIT_ID = "''' + BANNER_UNIT_ID + r'''";
    private AdView shamSoftBannerView;
    private View shamSoftWebView;
    private ViewGroup shamSoftWebParent;
    private FrameLayout.LayoutParams shamSoftWebLayoutParams;
    private int shamSoftBannerHeightPx = 0;
    private boolean shamSoftBannerLoaded = false;

    private void initializeShamSoftAds() {
        // SDK initialization is deliberately off the UI thread to avoid ANRs.
        new Thread(() -> {
            try {
                MobileAds.initialize(
                    this,
                    new InitializationConfig.Builder("''' + APP_ID + r'''").build(),
                    status -> runOnUiThread(this::loadShamSoftTestBanner)
                );
            } catch (Exception error) {
                Log.w(SHAMSOFT_AD_TAG, "Ad SDK initialization unavailable; app continues without ads.", error);
            }
        }, "ShamSoft-GMA-Init").start();
    }

    private void loadShamSoftTestBanner() {
        try {
            WebView webView = getBridge() == null ? null : getBridge().getWebView();
            if (webView == null || !(webView.getParent() instanceof ViewGroup)) {
                Log.w(SHAMSOFT_AD_TAG, "WebView parent unavailable; banner skipped safely.");
                return;
            }
            shamSoftWebView = webView;
            shamSoftWebParent = (ViewGroup) webView.getParent();
            if (!(webView.getLayoutParams() instanceof FrameLayout.LayoutParams)) {
                Log.w(SHAMSOFT_AD_TAG, "Unexpected WebView layout; banner skipped safely.");
                return;
            }
            shamSoftWebLayoutParams = new FrameLayout.LayoutParams(
                (FrameLayout.LayoutParams) webView.getLayoutParams()
            );

            int widthDp = Math.max(1, (int) (getResources().getDisplayMetrics().widthPixels /
                getResources().getDisplayMetrics().density));
            AdSize adSize = AdSize.getLargeAnchoredAdaptiveBannerAdSize(this, widthDp);
            shamSoftBannerHeightPx = adSize.getHeightInPixels(this);

            shamSoftBannerView = new AdView(this);
            shamSoftBannerView.setVisibility(View.GONE);
            FrameLayout.LayoutParams bannerParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                shamSoftBannerHeightPx,
                Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
            );
            shamSoftWebParent.addView(shamSoftBannerView, bannerParams);

            BannerAdRequest request = new BannerAdRequest.Builder(
                SHAMSOFT_BANNER_UNIT_ID, adSize
            ).build();

            shamSoftBannerView.loadAd(request, new AdLoadCallback<BannerAd>() {
                @Override
                public void onAdLoaded(BannerAd bannerAd) {
                    runOnUiThread(() -> {
                        shamSoftBannerLoaded = true;
                        updateShamSoftBannerForKeyboard();
                        Log.i(SHAMSOFT_AD_TAG, "Google test banner loaded.");
                    });
                }

                @Override
                public void onAdFailedToLoad(LoadAdError error) {
                    Log.w(SHAMSOFT_AD_TAG, "Test banner unavailable; app continues normally: " + error);
                    runOnUiThread(() -> {
                        shamSoftBannerLoaded = false;
                        if (shamSoftBannerView != null) shamSoftBannerView.setVisibility(View.GONE);
                        setShamSoftWebBottomInset(0);
                    });
                }
            });

            final View decor = getWindow().getDecorView();
            decor.getViewTreeObserver().addOnGlobalLayoutListener(
                new ViewTreeObserver.OnGlobalLayoutListener() {
                    @Override
                    public void onGlobalLayout() {
                        updateShamSoftBannerForKeyboard();
                    }
                }
            );
        } catch (Exception error) {
            Log.w(SHAMSOFT_AD_TAG, "Banner setup skipped safely; app continues normally.", error);
        }
    }

    private void updateShamSoftBannerForKeyboard() {
        if (!shamSoftBannerLoaded || shamSoftBannerView == null || shamSoftWebView == null) return;
        Rect visible = new Rect();
        View decor = getWindow().getDecorView();
        decor.getWindowVisibleDisplayFrame(visible);
        int screenHeight = decor.getRootView().getHeight();
        int keyboardThreshold = (int) (150 * getResources().getDisplayMetrics().density);
        boolean keyboardVisible = screenHeight - visible.bottom > keyboardThreshold;
        boolean show = !keyboardVisible;
        shamSoftBannerView.setVisibility(show ? View.VISIBLE : View.GONE);
        setShamSoftWebBottomInset(show ? shamSoftBannerHeightPx : 0);
    }

    private void setShamSoftWebBottomInset(int insetPx) {
        if (shamSoftWebView == null || shamSoftWebLayoutParams == null) return;
        shamSoftWebLayoutParams.bottomMargin = insetPx;
        shamSoftWebView.setLayoutParams(shamSoftWebLayoutParams);
    }

    @Override
    public void onDestroy() {
        if (shamSoftBannerView != null) {
            if (shamSoftBannerView.getParent() instanceof ViewGroup) {
                ((ViewGroup) shamSoftBannerView.getParent()).removeView(shamSoftBannerView);
            }
            shamSoftBannerView.destroy();
            shamSoftBannerView = null;
        }
        super.onDestroy();
    }
'''
    source = source.replace("public class MainActivity extends BridgeActivity {",
                            "public class MainActivity extends BridgeActivity {\n" + methods, 1)

if "initializeShamSoftAds();" not in source:
    source, count = re.subn(r"(super\.onCreate\(savedInstanceState\);\s*)",
                            r"\1        initializeShamSoftAds();\n", source, count=1)
    require(count == 1, "Could not insert AdMob initialization into MainActivity.")

main_activity.write_text(source)
print("GMA Next-Gen configured: SDK dependency, minSdk 24, compileSdk 35, manifest App ID, background initialization, test-only adaptive banner, keyboard-aware layout.")
