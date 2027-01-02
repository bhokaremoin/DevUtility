#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(SqliteModule, NSObject)

RCT_EXTERN_METHOD(query:(NSString *)sql
                  params:(NSArray *)params
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)
RCT_EXTERN_METHOD(runBatch:(NSArray *)statements
                  resolve:(RCTPromiseResolveBlock)resolve
                  reject:(RCTPromiseRejectBlock)reject)

@end
