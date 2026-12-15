package de.eyes;

import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.Activity;
import android.app.Instrumentation;
import android.app.UiAutomation;
import android.graphics.Rect;
import android.os.Bundle;
import android.util.Base64;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

public class Eyes extends Instrumentation {
    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        try {
            UiAutomation automation = getUiAutomation();
            AccessibilityServiceInfo info = automation.getServiceInfo();
            info.flags |= AccessibilityServiceInfo.FLAG_RETRIEVE_INTERACTIVE_WINDOWS | AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS | AccessibilityServiceInfo.FLAG_INCLUDE_NOT_IMPORTANT_VIEWS;
            automation.setServiceInfo(info);
            JSONArray nodes = new JSONArray();
            // A window just opened may have no root yet: the fullest of some looks is taken.
            JSONArray fullest = nodes;
            for (int i = 0; i < 15; i++) {
                nodes = new JSONArray();
                boolean whole = true, app = false;
                List<AccessibilityWindowInfo> windows = automation.getWindows();
                for (AccessibilityWindowInfo window : windows) {
                    AccessibilityNodeInfo root = window.getRoot();
                    if (root == null) { whole = false; continue; }
                    int had = nodes.length();
                    list(root, window, nodes);
                    app |= window.getType() == AccessibilityWindowInfo.TYPE_APPLICATION && nodes.length() - had > 2;
                }
                if (nodes.length() > fullest.length()) fullest = nodes;
                if (whole && app && i > 0) break;
                Thread.sleep(200);
            }
            result.putString("eyes", Base64.encodeToString(fullest.toString().getBytes("UTF-8"), Base64.NO_WRAP));
        } catch (Throwable wrong) {
            result.putString("wrong", wrong.toString());
        }
        finish(Activity.RESULT_OK, result);
    }

    private static void list(AccessibilityNodeInfo node, AccessibilityWindowInfo window, JSONArray into) throws Exception {
        if (node.isVisibleToUser()) {
            Rect b = new Rect();
            node.getBoundsInScreen(b);
            JSONObject o = new JSONObject();
            o.put("win", String.valueOf(window.getTitle())).put("type", window.getType()).put("layer", window.getLayer());
            o.put("pkg", String.valueOf(node.getPackageName())).put("cls", String.valueOf(node.getClassName()));
            if (node.getText() != null) o.put("text", node.getText().toString());
            if (node.getContentDescription() != null) o.put("desc", node.getContentDescription().toString());
            if (node.getViewIdResourceName() != null) o.put("id", node.getViewIdResourceName());
            if (node.getTextSelectionStart() >= 0) o.put("from", node.getTextSelectionStart()).put("to", node.getTextSelectionEnd());
            if (node.isScrollable()) o.put("scrolls", true);
            o.put("b", new JSONArray(new int[] {b.left, b.top, b.right, b.bottom}));
            into.put(o);
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            AccessibilityNodeInfo child = node.getChild(i);
            if (child != null) list(child, window, into);
        }
    }
}
