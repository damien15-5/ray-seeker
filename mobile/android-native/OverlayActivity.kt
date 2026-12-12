package PACKAGE_NAME

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import expo.modules.ReactActivityDelegateWrapper

class OverlayActivity : ReactActivity() {
  private fun prepare(i: Intent) {
    if (i.action == Intent.ACTION_VIEW && i.data?.host == "scan-clipboard") {
      i.putExtra("raySharedText", "__RAY_SCAN_CLIPBOARD__")
      return
    }
    if (i.action != Intent.ACTION_PROCESS_TEXT && i.action != Intent.ACTION_SEND) return
    val text = when (i.action) {
      Intent.ACTION_PROCESS_TEXT -> i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.toString()
      Intent.ACTION_SEND -> {
        val subj = i.getStringExtra(Intent.EXTRA_SUBJECT)?.trim().orEmpty()
        val body = i.getStringExtra(Intent.EXTRA_TEXT)?.trim().orEmpty()
        listOf(subj, body).filter { it.isNotEmpty() }.joinToString(" ")
      }
      else -> null
    } ?: ""
    i.putExtra("raySharedText", text)
    i.action = Intent.ACTION_VIEW
    i.data = null
  }
  override fun onCreate(savedInstanceState: Bundle?) { prepare(intent); super.onCreate(null) }
  override fun onNewIntent(intent: Intent) { prepare(intent); super.onNewIntent(intent); setIntent(intent) }
  override fun getMainComponentName(): String = "main"
  override fun createReactActivityDelegate(): ReactActivityDelegate {
    val delegate = object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle = Bundle().apply {
        putString("raySharedText", intent.getStringExtra("raySharedText"))
      }
    }
    return ReactActivityDelegateWrapper(this, BuildConfig.IS_NEW_ARCHITECTURE_ENABLED, delegate)
  }
}
