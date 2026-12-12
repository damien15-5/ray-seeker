package PACKAGE_NAME

import android.app.Service
import android.content.Intent
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.ViewConfiguration
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.math.abs

class RayBubbleService : Service() {
  private var windowManager: WindowManager? = null
  private var bubbleView: LinearLayout? = null

  override fun onBind(intent: Intent?): IBinder? = null

  private fun dp(v: Int): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v.toFloat(), resources.displayMetrics).toInt()

  override fun onCreate() {
    super.onCreate()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
      stopSelf()
      return
    }
    try {
      windowManager = getSystemService(WINDOW_SERVICE) as WindowManager

      val container = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER
        setPadding(dp(12), dp(9), dp(12), dp(9))
        elevation = dp(10).toFloat()
        background = GradientDrawable(
          GradientDrawable.Orientation.TL_BR,
          intArrayOf(Color.parseColor("#EE0B1220"), Color.parseColor("#EE162544"))
        ).apply {
          cornerRadius = dp(24).toFloat()
          setStroke(dp(1), Color.parseColor("#887DD3FC"))
        }
      }

      val dot = TextView(this).apply {
        text = "◆ "
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        setTextColor(Color.parseColor("#38BDF8"))
      }

      val label = TextView(this).apply {
        text = "Ray"
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
        setTypeface(Typeface.DEFAULT_BOLD)
        setTextColor(Color.WHITE)
      }

      container.addView(dot)
      container.addView(label)

      val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
      } else {
        @Suppress("DEPRECATION")
        WindowManager.LayoutParams.TYPE_PHONE
      }

      val params = WindowManager.LayoutParams(
        WindowManager.LayoutParams.WRAP_CONTENT,
        WindowManager.LayoutParams.WRAP_CONTENT,
        overlayType,
        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
        PixelFormat.TRANSLUCENT
      ).apply {
        gravity = Gravity.TOP or Gravity.END
        x = dp(12)
        y = dp(180)
      }

      val touchSlop = ViewConfiguration.get(this).scaledTouchSlop
      var downRawX = 0f
      var downRawY = 0f
      var startX = 0
      var startY = 0
      var moved = false
      var downTime = 0L

      container.setOnTouchListener { _, event ->
        when (event.actionMasked) {
          MotionEvent.ACTION_DOWN -> {
            downRawX = event.rawX
            downRawY = event.rawY
            startX = params.x
            startY = params.y
            moved = false
            downTime = System.currentTimeMillis()
            true
          }
          MotionEvent.ACTION_MOVE -> {
            val dx = (downRawX - event.rawX).toInt()
            val dy = (event.rawY - downRawY).toInt()
            if (abs(dx) > touchSlop || abs(dy) > touchSlop) {
              moved = true
            }
            if (moved) {
              params.x = (startX + dx).coerceAtLeast(dp(4))
              params.y = (startY + dy).coerceAtLeast(dp(48))
              try {
                windowManager?.updateViewLayout(container, params)
              } catch (_: Exception) {
              }
            }
            true
          }
          MotionEvent.ACTION_UP -> {
            val elapsed = System.currentTimeMillis() - downTime
            if (!moved && elapsed >= 650) {
              Toast.makeText(this, "Ray Floating Bubble hidden", Toast.LENGTH_SHORT).show()
              stopSelf()
            } else if (!moved) {
              val scanIntent = Intent(Intent.ACTION_VIEW, Uri.parse("ray://scan-clipboard"), this, OverlayActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
              startActivity(scanIntent)
            }
            true
          }
          else -> false
        }
      }

      windowManager?.addView(container, params)
      bubbleView = container
    } catch (_: Exception) {
      stopSelf()
    }
  }

  override fun onDestroy() {
    bubbleView?.let { v ->
      try {
        windowManager?.removeView(v)
      } catch (_: Exception) {
      }
    }
    bubbleView = null
    super.onDestroy()
  }
}
