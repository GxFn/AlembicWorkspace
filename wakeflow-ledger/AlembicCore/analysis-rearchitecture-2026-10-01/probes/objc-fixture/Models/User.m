#import "User.h"
#import "NSString+Validation.h"

@implementation User

- (instancetype)initWithName:(NSString *)name age:(NSInteger)age {
    self = [super init];
    if (self) {
        _name = [name copy];
        _age = age;
        [self validate];
    }
    return self;
}

- (void)validate {
    if (![self.name isValidUserName]) {
        NSLog(@"invalid name");
    }
}

- (BOOL)isAdult {
    return self.age >= 18;
}

+ (User *)guestUser {
    return [[User alloc] initWithName:@"guest" age:0];
}

@end
