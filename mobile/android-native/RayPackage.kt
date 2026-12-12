package PACKAGE_NAME

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File

class RayModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
 override fun getName() = "RayWidget"

 private fun broadcastWidgetUpdate() {
  val manager = AppWidgetManager.getInstance(context)
  val ids = manager.getAppWidgetIds(ComponentName(context, RayWidgetProvider::class.java))
  context.sendBroadcast(
   Intent(context, RayWidgetProvider::class.java)
    .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
    .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
  )
 }

 @ReactMethod fun update(you: String, ray: String) {
  context.getSharedPreferences("ray_widget", 0).edit()
   .putString("you_roi_str", you)
   .putString("ray_roi_str", ray)
   .apply()
  broadcastWidgetUpdate()
 }

 @ReactMethod fun updateUniverse(you: String, ray: String, ticker: String) {
  context.getSharedPreferences("ray_widget", 0).edit()
   .putString("you_roi_str", you)
   .putString("ray_roi_str", ray)
   .putString("ticker_str", ticker)
   .apply()
  broadcastWidgetUpdate()
 }

 @ReactMethod fun updateWidgetState(you: String, ray: String, ticker: String, mood: String) {
  context.getSharedPreferences("ray_widget", 0).edit()
   .putString("you_roi_str", you)
   .putString("ray_roi_str", ray)
   .putString("ticker_str", ticker)
   .putString("mood_str", mood)
   .apply()
  broadcastWidgetUpdate()
 }

 @ReactMethod fun requestPinWidget(promise: Promise) {
  try {
   val manager = AppWidgetManager.getInstance(context)
   val provider = ComponentName(context, RayWidgetProvider::class.java)
   if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && manager.isRequestPinAppWidgetSupported) {
    promise.resolve(manager.requestPinAppWidget(provider, null, null))
   } else {
    promise.resolve(false)
   }
  } catch (_: Exception) {
   promise.resolve(false)
  }
 }

 @ReactMethod fun configure(apiUrl: String, wallet: String) {
  context.getSharedPreferences("ray_widget", 0).edit()
   .putString("api_url", apiUrl)
   .putString("wallet", wallet)
   .apply()
  broadcastWidgetUpdate()
 }

 @ReactMethod fun closeOverlay() {
  if (currentActivity?.javaClass?.simpleName == "OverlayActivity") {
   currentActivity?.finish()
  }
 }

 @ReactMethod fun showQuickScanNotification() {
  try {
   if (Build.VERSION.SDK_INT >= 33 &&
       context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
    return
   }
   val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
   val channelId = "ray_quick_scan"
   if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
    val ch = NotificationChannel(channelId, "Ray Paste-to-Ray Shortcut", NotificationManager.IMPORTANCE_LOW)
    ch.description = "Quick status bar shortcut to scan your copied Solana contract from any app"
    nm.createNotificationChannel(ch)
   }
   val scanIntent = Intent(Intent.ACTION_VIEW, Uri.parse("ray://scan-clipboard"), context, OverlayActivity::class.java)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
   val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
   val pending = PendingIntent.getActivity(context, 202, scanIntent, flags)
   val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
    Notification.Builder(context, channelId)
   } else {
    @Suppress("DEPRECATION")
    Notification.Builder(context)
   }
   val notif = builder
    .setSmallIcon(context.applicationInfo.icon)
    .setContentTitle("Paste to Ray Ready")
    .setContentText("Tap anytime after copying a token link or CA")
    .setOngoing(true)
    .setContentIntent(pending)
    .build()
   nm.notify(4201, notif)
  } catch (_: Exception) {
  }
 }

 @ReactMethod fun hideQuickScanNotification() {
  try {
   val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
   nm.cancel(4201)
  } catch (_: Exception) {
  }
 }

 @ReactMethod fun canDrawOverlays(promise: Promise) {
  try {
   val allowed = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
    Settings.canDrawOverlays(context)
   } else {
    true
   }
   promise.resolve(allowed)
  } catch (_: Exception) {
   promise.resolve(false)
  }
 }

 @ReactMethod fun requestOverlayPermission(promise: Promise) {
  try {
   if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
    val intent = Intent(
     Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
     Uri.parse("package:" + context.packageName)
    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(intent)
   }
   promise.resolve(true)
  } catch (_: Exception) {
   promise.resolve(false)
  }
 }

 @ReactMethod fun showFloatingBubble(promise: Promise) {
  try {
   if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
    promise.resolve(false)
    return
   }
   context.startService(Intent(context, RayBubbleService::class.java))
   promise.resolve(true)
  } catch (_: Exception) {
   promise.resolve(false)
  }
 }

 @ReactMethod fun hideFloatingBubble(promise: Promise) {
  try {
   context.stopService(Intent(context, RayBubbleService::class.java))
   promise.resolve(true)
  } catch (_: Exception) {
   promise.resolve(false)
  }
 }

 @ReactMethod fun recognizeTextFromImage(imageUri: String, promise: Promise) {
  var tempPath: String? = null
  try {
   val parsed = if (imageUri.startsWith("file://") || imageUri.startsWith("content://")) {
    Uri.parse(imageUri)
   } else {
    Uri.fromFile(File(imageUri))
   }
   if (parsed.scheme == "file") {
    tempPath = parsed.path
   }
   val image = InputImage.fromFilePath(context, parsed)
   val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
   recognizer.process(image)
    .addOnSuccessListener { visionText ->
     val lines = mutableListOf<String>()
     visionText?.textBlocks?.forEach { block ->
      block.lines.forEach { line ->
       val t = line.text.trim()
       if (t.isNotEmpty()) lines.add(t)
      }
     }
     val joined = if (lines.isNotEmpty()) lines.joinToString("\n") else (visionText?.text ?: "")
     recognizer.close()
     tempPath?.let { p -> try { File(p).delete() } catch (_: Exception) {} }
     promise.resolve(joined)
    }
    .addOnFailureListener { err ->
     recognizer.close()
     tempPath?.let { p -> try { File(p).delete() } catch (_: Exception) {} }
     promise.reject("OCR_FAILED", err.message ?: "Text recognition failed", err)
    }
  } catch (err: Exception) {
   tempPath?.let { p -> try { File(p).delete() } catch (_: Exception) {} }
   promise.reject("OCR_INPUT_ERROR", err.message ?: "Unable to read image for OCR", err)
  }
 }
}
class RayPackage : ReactPackage {
 override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(RayModule(context))
 override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
