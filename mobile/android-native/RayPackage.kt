package PACKAGE_NAME

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager

class RayModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
 override fun getName() = "RayWidget"
 @ReactMethod fun update(you: String, ray: String) {
  context.getSharedPreferences("ray_widget", 0).edit().putString("you_roi_str", you).putString("ray_roi_str", ray).apply()
  val manager = AppWidgetManager.getInstance(context)
  val ids = manager.getAppWidgetIds(ComponentName(context, RayWidgetProvider::class.java))
  context.sendBroadcast(Intent(context, RayWidgetProvider::class.java).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
 }
 @ReactMethod fun configure(apiUrl: String, wallet: String) {
  context.getSharedPreferences("ray_widget", 0).edit().putString("api_url", apiUrl).putString("wallet", wallet).apply()
  val manager = AppWidgetManager.getInstance(context)
  context.sendBroadcast(Intent(context, RayWidgetProvider::class.java).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, manager.getAppWidgetIds(ComponentName(context, RayWidgetProvider::class.java))))
 }
 @ReactMethod fun closeOverlay() { currentActivity?.finish() }
}
class RayPackage : ReactPackage {
 override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(RayModule(context))
 override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
