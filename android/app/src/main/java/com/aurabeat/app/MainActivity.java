package com.aurabeat.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

import androidx.core.content.ContextCompat;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private volatile boolean backgroundAudioActive = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(Color.parseColor("#070707"));
            window.setNavigationBarColor(Color.parseColor("#070707"));
        }

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.setBackgroundColor(Color.parseColor("#070707"));

            WebSettings settings = webView.getSettings();
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setJavaScriptCanOpenWindowsAutomatically(true);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
            }

            webView.addJavascriptInterface(new AurabeatNativeBridge(), "AurabeatNative");
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        if (backgroundAudioActive && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().onResume();
            getBridge().getWebView().resumeTimers();
        }
    }

    @Override
    public void onStop() {
        super.onStop();
        if (backgroundAudioActive && getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().onResume();
            getBridge().getWebView().resumeTimers();
        }
    }

    @Override
    public void onDestroy() {
        backgroundAudioActive = false;
        stopService(new Intent(this, AurabeatAudioService.class));
        super.onDestroy();
    }

    private class AurabeatNativeBridge {
        @JavascriptInterface
        public boolean isNativeApp() {
            return true;
        }

        @JavascriptInterface
        public void startBackgroundAudio(String title, String artist) {
            backgroundAudioActive = true;
            Intent intent = new Intent(MainActivity.this, AurabeatAudioService.class);
            intent.setAction(AurabeatAudioService.ACTION_START);
            intent.putExtra(AurabeatAudioService.EXTRA_TITLE, title);
            intent.putExtra(AurabeatAudioService.EXTRA_ARTIST, artist);
            ContextCompat.startForegroundService(MainActivity.this, intent);
        }

        @JavascriptInterface
        public void stopBackgroundAudio() {
            backgroundAudioActive = false;
            Intent intent = new Intent(MainActivity.this, AurabeatAudioService.class);
            intent.setAction(AurabeatAudioService.ACTION_STOP);
            startService(intent);
        }
    }
}
