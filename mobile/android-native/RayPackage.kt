package PACKAGE_NAME

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager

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
}
class RayPackage : ReactPackage {
 override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(RayModule(context))
 override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
