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
 private fun fetchJson(urlStr: String): JSONObject {
  val connection = URL(urlStr).openConnection() as HttpURLConnection
  connection.connectTimeout = 10000
  connection.readTimeout = 15000
  try {
   if (connection.responseCode != 200) throw IllegalStateException("HTTP ${connection.responseCode}")
   return JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
  } finally {
   connection.disconnect()
  }
 }

 private fun render(context: Context, manager: AppWidgetManager, ids: IntArray) {
  val prefs = context.getSharedPreferences("ray_widget", Context.MODE_PRIVATE)
  val defaultTicker = "SOL · JUP · NVDAx · Live CoinGecko"
  val youRoi = prefs.getString("you_roi_str", "—") ?: "—"
  val rayRoi = prefs.getString("ray_roi_str", "—") ?: "—"
  val ticker = prefs.getString("ticker_str", defaultTicker) ?: defaultTicker
  val mood = prefs.getString("mood_str", "") ?: ""
  val rayLabel = if (mood.isNotEmpty()) "Ray $mood" else "Ray"

  for (id in ids) {
   val views = RemoteViews(context.packageName, R.layout.ray_widget)
   views.setTextViewText(R.id.you_roi, youRoi)
   views.setTextViewText(R.id.ray_roi, rayRoi)
   views.setTextViewText(R.id.ray_tile_label, rayLabel)
   views.setTextViewText(R.id.universe_ticker, ticker)
   val intent = Intent(Intent.ACTION_VIEW, Uri.parse("ray://scan-clipboard"), context, OverlayActivity::class.java)
    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
   views.setOnClickPendingIntent(
    R.id.scan,
    PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
   )
   manager.updateAppWidget(id, views)
  }
 }

 override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
  render(context, manager, ids)
  val prefs = context.getSharedPreferences("ray_widget", Context.MODE_PRIVATE)
  val base = prefs.getString("api_url", null)?.trim()
  if (base.isNullOrEmpty()) return
  val wallet = prefs.getString("wallet", null)?.trim().orEmpty()
  val pending = goAsync()
  val executor = Executors.newSingleThreadExecutor()
  executor.execute {
   try {
    try {
     val universe = fetchJson(base.trimEnd('/') + "/universe")
     val tokens = universe.optJSONArray("tokens")
     if (tokens != null) {
      val parts = mutableListOf<String>()
      for (i in 0 until tokens.length()) {
       if (parts.size >= 3) break
       val item = tokens.optJSONObject(i) ?: continue
       if (item.isNull("price_usd")) continue
       val price = item.optDouble("price_usd", Double.NaN)
       if (price.isNaN()) continue
       val symbol = item.optString("symbol").ifBlank { item.optString("core_id") }
       if (symbol.isBlank()) continue
       val formattedPrice = if (price > 0.0 && price < 0.01) {
        String.format(Locale.US, "$%.4f", price)
       } else {
        String.format(Locale.US, "$%.2f", price)
       }
       parts.add("$symbol $formattedPrice")
      }
      if (parts.isNotEmpty()) {
       prefs.edit().putString("ticker_str", parts.joinToString(" · ")).apply()
      }
     }
    } catch (_: Exception) {
    }

    if (wallet.isNotEmpty()) {
     try {
      val data = fetchJson(base.trimEnd('/') + "/scoreboard?wallet=" + Uri.encode(wallet))
      val youSection = data.optJSONObject("you")
      val raySection = data.optJSONObject("ray")
      fun formatSide(section: JSONObject?): String {
       if (section == null || section.isNull("roi_pct")) return "—"
       return String.format(Locale.US, "%.2f%%", section.getDouble("roi_pct"))
      }
      val youCount = youSection?.optInt("trade_count", 0) ?: 0
      val hasYouRoi = youSection != null && !youSection.isNull("roi_pct")
      val mood = if (youCount > 0 && hasYouRoi) {
       val youPct = youSection!!.getDouble("roi_pct")
       val effectiveRayPct = if (raySection != null && !raySection.isNull("roi_pct")) raySection.getDouble("roi_pct") else 0.0
       when {
        effectiveRayPct > youPct -> "\uD83D\uDE02"
        effectiveRayPct < youPct -> "\uD83D\uDE21"
        else -> ""
       }
      } else {
       ""
      }
      prefs.edit()
       .putString("you_roi_str", formatSide(youSection))
       .putString("ray_roi_str", formatSide(raySection))
       .putString("mood_str", mood)
       .apply()
     } catch (_: Exception) {
      prefs.edit().putString("you_roi_str", "—").putString("ray_roi_str", "—").putString("mood_str", "").apply()
     }
    }
   } finally {
    render(context, manager, ids)
    pending.finish()
    executor.shutdown()
   }
  }
 }
}
