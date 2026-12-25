package com.nocturne.metadata

import android.media.MediaMetadataRetriever
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.nocturne.specs.NativeAudioMetadataSpec
import java.io.File
import java.util.concurrent.Executors

/** Reads tags and cover art from a local audio file. */
class AudioMetadataModule(context: ReactApplicationContext) : NativeAudioMetadataSpec(context) {
  private val executor = Executors.newSingleThreadExecutor()

  override fun getName() = NAME

  override fun read(path: String, artworkPath: String, promise: Promise) {
    executor.execute {
      val retriever = MediaMetadataRetriever()
      try {
        retriever.setDataSource(path)
        fun tag(key: Int): String? = retriever.extractMetadata(key)
        if (tag(MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO) == null) {
          promise.reject("not_audio", "The file has no audio track")
          return@execute
        }
        val picture = retriever.embeddedPicture
        if (picture != null) File(artworkPath).writeBytes(picture)

        promise.resolve(
          Arguments.createMap().apply {
            putString("title", tag(MediaMetadataRetriever.METADATA_KEY_TITLE))
            putString(
              "artist",
              tag(MediaMetadataRetriever.METADATA_KEY_ARTIST)
                ?: tag(MediaMetadataRetriever.METADATA_KEY_ALBUMARTIST),
            )
            putString("album", tag(MediaMetadataRetriever.METADATA_KEY_ALBUM))
            val millis = tag(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDoubleOrNull() ?: 0.0
            putDouble("durationSeconds", millis / 1000)
            putBoolean("hasArtwork", picture != null)
          },
        )
      } catch (error: Exception) {
        promise.reject("unreadable", "The file could not be read as audio", error)
      } finally {
        retriever.release()
      }
    }
  }

  override fun invalidate() {
    executor.shutdown()
    super.invalidate()
  }

  companion object {
    const val NAME = "AudioMetadata"
  }
}
