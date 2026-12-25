#import "RCTAudioMetadata.h"
#import <AVFoundation/AVFoundation.h>

static id Nullable(id value)
{
  return value ?: [NSNull null];
}

static AVMetadataItem *Item(AVAsset *asset, AVMetadataIdentifier identifier)
{
  return [AVMetadataItem metadataItemsFromArray:asset.commonMetadata filteredByIdentifier:identifier].firstObject;
}

@implementation RCTAudioMetadata

+ (NSString *)moduleName
{
  return @"AudioMetadata";
}

- (std::shared_ptr<facebook::react::TurboModule>)getTurboModule:
    (const facebook::react::ObjCTurboModule::InitParams &)params
{
  return std::make_shared<facebook::react::NativeAudioMetadataSpecJSI>(params);
}

- (void)read:(NSString *)path
    artworkPath:(NSString *)artworkPath
        resolve:(RCTPromiseResolveBlock)resolve
         reject:(RCTPromiseRejectBlock)reject
{
  // Precise timing matters for MP3 files without a length header.
  AVURLAsset *asset = [AVURLAsset URLAssetWithURL:[NSURL fileURLWithPath:path]
                                          options:@{AVURLAssetPreferPreciseDurationAndTimingKey : @YES}];
  NSArray<NSString *> *keys = @[ @"tracks", @"duration", @"commonMetadata" ];
  [asset loadValuesAsynchronouslyForKeys:keys
                       completionHandler:^{
    for (NSString *key in keys) {
      NSError *error = nil;
      if ([asset statusOfValueForKey:key error:&error] != AVKeyValueStatusLoaded) {
        reject(@"unreadable", @"The file could not be read as audio", error);
        return;
      }
    }
    if ([asset tracksWithMediaType:AVMediaTypeAudio].count == 0) {
      reject(@"not_audio", @"The file has no audio track", nil);
      return;
    }

    NSData *picture = Item(asset, AVMetadataCommonIdentifierArtwork).dataValue;
    BOOL hasArtwork = picture != nil && [picture writeToFile:artworkPath atomically:YES];
    double seconds = CMTimeGetSeconds(asset.duration);

    resolve(@{
      @"title" : Nullable(Item(asset, AVMetadataCommonIdentifierTitle).stringValue),
      @"artist" : Nullable(Item(asset, AVMetadataCommonIdentifierArtist).stringValue),
      @"album" : Nullable(Item(asset, AVMetadataCommonIdentifierAlbumName).stringValue),
      @"durationSeconds" : @(isfinite(seconds) ? seconds : 0),
      @"hasArtwork" : @(hasArtwork),
    });
  }];
}

@end
