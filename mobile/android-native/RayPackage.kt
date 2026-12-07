package PACKAGE_NAME

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager

class RayModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
 override fun getName() = "RayWidget"
 @ReactMethod fun update(you: String, ray: String) {
  context.getSharedPreferences("ray_widget", 0).edit().putString("you_roi_str", you).putString("ray_roi_str", ray).apply()
  val manager = AppWidgetManager.getInstance(context)
  val ids = manager.getAppWidgetIds(ComponentName(context, RayWidgetProvider::class.java))
  RayWidgetProvider().onUpdate(context, manager, ids)
 }
 @ReactMethod fun closeOverlay() { currentActivity?.finish() }
}
class RayPackage : ReactPackage {
 override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> = listOf(RayModule(context))
 override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}
