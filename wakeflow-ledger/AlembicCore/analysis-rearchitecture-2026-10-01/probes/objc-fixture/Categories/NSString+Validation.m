#import "NSString+Validation.h"

@implementation NSString (Validation)

- (BOOL)isValidUserName {
    return [[self trimmed] length] > 2;
}

- (NSString *)trimmed {
    return [self stringByTrimmingCharactersInSet:[NSCharacterSet whitespaceCharacterSet]];
}

@end
