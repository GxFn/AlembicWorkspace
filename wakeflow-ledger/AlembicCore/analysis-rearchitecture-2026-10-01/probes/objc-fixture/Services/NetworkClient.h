#import <Foundation/Foundation.h>

@class NetworkClient;

@protocol NetworkClientDelegate <NSObject>
- (void)networkClient:(NetworkClient *)client didFailWithError:(NSError *)error;
@optional
- (void)networkClientDidFinish:(NetworkClient *)client;
@end

typedef void (^NetworkCompletion)(NSDictionary *response, NSError *error);

@interface NetworkClient : NSObject
@property (nonatomic, weak) id<NetworkClientDelegate> delegate;
+ (instancetype)sharedClient;
- (void)GET:(NSString *)path parameters:(NSDictionary *)parameters completion:(NetworkCompletion)completion;
- (void)cancelAll;
@end
