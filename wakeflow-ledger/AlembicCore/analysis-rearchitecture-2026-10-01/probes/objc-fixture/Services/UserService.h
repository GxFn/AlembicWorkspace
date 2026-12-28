#import <Foundation/Foundation.h>
@class User;

@interface UserService : NSObject
+ (instancetype)shared;
- (void)loginWithName:(NSString *)name password:(NSString *)password completion:(void (^)(User *user, NSError *error))completion;
- (void)logout;
@end
