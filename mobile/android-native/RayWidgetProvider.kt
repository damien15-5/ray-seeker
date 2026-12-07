package PACKAGE_NAME

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews

class RayWidgetProvider : AppWidgetProvider() {
 override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
  val prefs = context.getSharedPreferences("ray_widget", Context.MODE_PRIVATE)
  for (id in ids) {
   val views = RemoteViews(context.packageName, R.layout.ray_widget)
   views.setTextViewText(R.id.you_roi, "YOU  " + (prefs.getString("you_roi_str", "—") ?: "—"))
   views.setTextViewText(R.id.ray_roi, "RAY  " + (prefs.getString("ray_roi_str", "—") ?: "—"))
   val intent = Intent(Intent.ACTION_VIEW, Uri.parse("ray://scan-clipboard"), context, OverlayActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
   views.setOnClickPendingIntent(R.id.scan, PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
   manager.updateAppWidget(id, views)
  }
 }
}
