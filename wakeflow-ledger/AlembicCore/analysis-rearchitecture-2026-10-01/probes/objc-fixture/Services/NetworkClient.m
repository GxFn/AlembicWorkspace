#import "NetworkClient.h"

static NSString *BuildURL(NSString *path) {
    return [NSString stringWithFormat:@"https://example.com/%@", path];
}

@implementation NetworkClient

+ (instancetype)sharedClient {
    static NetworkClient *client;
    static dispatch_once_t onceToken;
    dispatch_once(&onceToken, ^{
        client = [[NetworkClient alloc] init];
    });
    return client;
}

- (void)GET:(NSString *)path parameters:(NSDictionary *)parameters completion:(NetworkCompletion)completion {
    NSString *url = BuildURL(path);
    [self performRequestWithURL:url completion:^(NSDictionary *response, NSError *error) {
        if (error) {
            [self.delegate networkClient:self didFailWithError:error];
        } else {
            [self notifyFinished];
        }
        completion(response, error);
    }];
}

- (void)performRequestWithURL:(NSString *)url completion:(NetworkCompletion)completion {
    dispatch_async(dispatch_get_main_queue(), ^{
        completion(@{}, nil);
    });
}

- (void)notifyFinished {
    if ([self.delegate respondsToSelector:@selector(networkClientDidFinish:)]) {
        [self.delegate networkClientDidFinish:self];
    }
}

- (void)cancelAll {
}

@end
