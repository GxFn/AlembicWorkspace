#import "UserService.h"
#import "NetworkClient.h"
#import "User.h"
#import "NSString+Validation.h"

@interface UserService () <NetworkClientDelegate>
@property (nonatomic, strong) NetworkClient *client;
@property (nonatomic, strong) User *currentUser;
@end

@implementation UserService

+ (instancetype)shared {
    static UserService *service;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        service = [[UserService alloc] init];
    });
    return service;
}

- (instancetype)init {
    self = [super init];
    if (self) {
        _client = [NetworkClient sharedClient];
        _client.delegate = self;
    }
    return self;
}

- (void)loginWithName:(NSString *)name password:(NSString *)password completion:(void (^)(User *user, NSError *error))completion {
    if (![[name trimmed] isValidUserName]) {
        completion(nil, [NSError errorWithDomain:@"user" code:1 userInfo:nil]);
        return;
    }
    [self.client GET:@"login" parameters:@{@"name": name} completion:^(NSDictionary *response, NSError *error) {
        User *user = [[User alloc] initWithName:name age:20];
        self.currentUser = user;
        [self trackLogin:user];
        completion(user, error);
    }];
}

- (void)trackLogin:(User *)user {
    if ([user isAdult]) {
        NSLog(@"adult");
    }
}

- (void)logout {
    self.currentUser = [User guestUser];
    [self.client cancelAll];
}

#pragma mark - NetworkClientDelegate

- (void)networkClient:(NetworkClient *)client didFailWithError:(NSError *)error {
    [self logout];
}

@end
