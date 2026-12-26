const fs = require("fs");
const cp = require("child_process");

const files = cp.execSync("find android/app/src/main/java -name 'MainActivity.*'").toString().trim().split("\n");
for (const f of files) {
  if (!f) continue;
  let c = fs.readFileSync(f, "utf8");
  if (c.includes("NativeHaptic")) continue;
  if (f.endsWith(".java")) {
    c = c.replace(
      "import com.getcapacitor.BridgeActivity;",
      "import android.os.Bundle;\nimport android.view.HapticFeedbackConstants;\nimport android.webkit.JavascriptInterface;\nimport com.getcapacitor.BridgeActivity;"
    );
    const injectJava = `  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    if (this.bridge != null && this.bridge.getWebView() != null) {
      this.bridge.getWebView().addJavascriptInterface(new Object() {
        @JavascriptInterface public void tap() {
          runOnUiThread(() -> getWindow().getDecorView().performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING));
        }
        @JavascriptInterface public void confirm() {
          runOnUiThread(() -> getWindow().getDecorView().performHapticFeedback(HapticFeedbackConstants.CONFIRM, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING));
        }
      }, "NativeHaptic");
    }
  }`;
    c = c.replace(/public class MainActivity extends BridgeActivity\s*\{/, "public class MainActivity extends BridgeActivity {\n" + injectJava);
  } else if (f.endsWith(".kt")) {
    c = c.replace(
      "import com.getcapacitor.BridgeActivity",
      "import android.os.Bundle\nimport android.view.HapticFeedbackConstants\nimport android.webkit.JavascriptInterface\nimport com.getcapacitor.BridgeActivity"
    );
    const injectKt = `  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    this.bridge?.webView?.addJavascriptInterface(object {
      @JavascriptInterface fun tap() { runOnUiThread { window.decorView.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING) } }
      @JavascriptInterface fun confirm() { runOnUiThread { window.decorView.performHapticFeedback(HapticFeedbackConstants.CONFIRM, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING) } }
    }, "NativeHaptic")
  }`;
    c = c.replace(/class MainActivity\s*:\s*BridgeActivity\(\)\s*\{/, "class MainActivity : BridgeActivity() {\n" + injectKt);
  }
  fs.writeFileSync(f, c);
  console.log("Injected NativeHaptic into " + f);
}
