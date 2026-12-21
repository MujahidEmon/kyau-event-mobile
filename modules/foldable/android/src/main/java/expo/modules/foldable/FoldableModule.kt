package expo.modules.foldable

import androidx.window.layout.FoldingFeature
import androidx.window.layout.WindowInfoTracker
import androidx.window.layout.WindowLayoutInfo
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import java.util.concurrent.atomic.AtomicReference

/**
 * Exposes Android foldable hinge/posture state using Jetpack WindowManager.
 * Returns a safe default state on non-foldable devices and when the activity
 * is unavailable. The JS wrapper falls back to window size classes in Expo Go.
 */
class FoldableModule : Module() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
  private var trackingJob: Job? = null

  private val latestState = AtomicReference<Map<String, Any?>>(
    mapOf(
      "supported" to false,
      "hasHinge" to false,
      "folded" to false,
      "foldState" to "NONE",
      "orientation" to "NONE",
      "occlusion" to "NONE",
      "separating" to false,
      "hingeBounds" to null,
      "hingeRatio" to null,
      "windowBounds" to null
    )
  )

  private fun updateFrom(info: WindowLayoutInfo, windowWidth: Int, windowHeight: Int) {
    val feature = info.displayFeatures.filterIsInstance<FoldingFeature>().firstOrNull()
    val orientation = when (feature?.orientation) {
      FoldingFeature.Orientation.VERTICAL -> "VERTICAL"
      FoldingFeature.Orientation.HORIZONTAL -> "HORIZONTAL"
      else -> "NONE"
    }
    val foldState = when (feature?.state) {
      FoldingFeature.State.FLAT -> "FLAT"
      FoldingFeature.State.HALF_OPENED -> "HALF_OPENED"
      else -> "NONE"
    }
    val occlusion = when (feature?.occlusionType) {
      FoldingFeature.OcclusionType.FULL -> "FULL"
      FoldingFeature.OcclusionType.NONE -> "NONE"
      else -> "NONE"
    }
    val bounds = feature?.bounds
    val ratio = if (feature == null || windowWidth <= 0 || windowHeight <= 0) {
      null
    } else if (orientation == "VERTICAL") {
      ((bounds?.left ?: 0) + (bounds?.right ?: 0)) / 2f / windowWidth
    } else {
      ((bounds?.top ?: 0) + (bounds?.bottom ?: 0)) / 2f / windowHeight
    }

    latestState.set(
      mapOf(
        "supported" to (feature != null),
        "hasHinge" to (feature != null),
        "folded" to (foldState == "HALF_OPENED"),
        "foldState" to foldState,
        "orientation" to orientation,
        "occlusion" to occlusion,
        "separating" to (feature?.isSeparating ?: false),
        "hingeBounds" to bounds?.let {
          mapOf(
            "left" to it.left,
            "top" to it.top,
            "right" to it.right,
            "bottom" to it.bottom
          )
        },
        "hingeRatio" to ratio,
        "windowBounds" to mapOf("width" to windowWidth, "height" to windowHeight)
      )
    )
  }

  override fun definition() = ModuleDefinition {
    Name("FoldableModule")
    Events("onFoldChanged")

    Function("getFoldState") {
      latestState.get()
    }

    OnStartObserving("onFoldChanged") {
      val activity = appContext.currentActivity ?: return@OnStartObserving
      trackingJob?.cancel()
      trackingJob = scope.launch {
        val tracker = WindowInfoTracker.getOrCreate(activity)
        tracker.windowLayoutInfo(activity).collect { info ->
          val width = activity.window.decorView.width
          val height = activity.window.decorView.height
          updateFrom(info, width, height)
          sendEvent("onFoldChanged", latestState.get())
        }
      }
    }

    OnStopObserving("onFoldChanged") {
      trackingJob?.cancel()
      trackingJob = null
    }

    OnDestroy {
      trackingJob?.cancel()
      scope.cancel()
    }
  }
}
