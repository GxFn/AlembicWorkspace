#import "LoginViewController.h"
#import "UserService.h"
#import "User.h"

@interface LoginViewController ()
@property (nonatomic, strong) UITextField *nameField;
@end

@implementation LoginViewController

- (void)viewDidLoad {
    [super viewDidLoad];
    [self setupViews];
}

- (void)setupViews {
    self.nameField = [[UITextField alloc] initWithFrame:CGRectZero];
    [self.view addSubview:self.nameField];
}

- (void)onLoginTapped:(id)sender {
    __weak typeof(self) weakSelf = self;
    [[UserService shared] loginWithName:self.nameField.text password:@"x" completion:^(User *user, NSError *error) {
        [weakSelf showResult:user];
    }];
}

- (void)showResult:(User *)user {
    if ([user isAdult]) {
        [self dismissViewControllerAnimated:YES completion:nil];
    } else {
        [[UserService shared] logout];
    }
}

@end
