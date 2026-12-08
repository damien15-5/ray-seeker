package PACKAGE_NAME

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors

class RayWidgetProvider : AppWidgetProvider() {
 private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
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
 override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
  render(context, manager, ids)
  val prefs = context.getSharedPreferences("ray_widget", Context.MODE_PRIVATE)
  val base = prefs.getString("api_url", null) ?: return
  val wallet = prefs.getString("wallet", null) ?: return
  val pending = goAsync()
  val executor = Executors.newSingleThreadExecutor()
  executor.execute {
   try {
    val connection = URL(base.trimEnd('/') + "/scoreboard?wallet=" + Uri.encode(wallet)).openConnection() as HttpURLConnection
    connection.connectTimeout = 10000; connection.readTimeout = 15000
    try {
     if (connection.responseCode != 200) throw IllegalStateException("Scoreboard unavailable")
     val data = JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
     fun value(side: String): String {
      val section = data.optJSONObject(side) ?: return "—"
      if (section.isNull("roi_pct")) return "—"
      return String.format(Locale.US, "%.2f%%", section.getDouble("roi_pct"))
     }
     prefs.edit().putString("you_roi_str", value("you")).putString("ray_roi_str", value("ray")).apply()
    } finally { connection.disconnect() }
   } catch (_: Exception) {
    prefs.edit().putString("you_roi_str", "—").putString("ray_roi_str", "—").apply()
   } finally { render(context, manager, ids); pending.finish(); executor.shutdown() }
  }
 }
}
