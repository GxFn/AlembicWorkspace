import Foundation

final class Analytics {
    static let shared = Analytics()

    func trackLogin(name: String) {
        let service = UserService.shared()
        service.login(withName: name, password: "x") { user, error in
            self.record(user?.isAdult() ?? false)
        }
    }

    func record(_ adult: Bool) {
        if adult { print("adult") }
    }

    func reset() {
        UserService.shared().logout()
        NetworkClient.shared().cancelAll()
    }
}
