import Foundation

func topLevelHelper() -> Int { 1 }
let topLevelValue = topLevelHelper()

protocol Greeter {
    func greet(name: String) -> String
}

final class Repo {
    func load() -> [String] { [] }
    static func make() -> Repo { Repo() }
}

final class Service: Greeter {
    private let repo: Repo
    private let cache = Cache.build()
    lazy var formatter: Formatter = makeFormatter()
    var onDone: (() -> Void)?

    init(repo: Repo) {
        self.repo = repo
        configure()
        Logger.log("init")
    }

    deinit {
        teardown()
    }

    func configure() {}
    func teardown() {}
    func makeFormatter() -> Formatter { Formatter() }

    func greet(name: String) -> String {
        let items = repo.load()
        let result = items.map { transform($0) }.filter { $0.isEmpty == false }
        DispatchQueue.main.async { [weak self] in
            self?.finish(result)
        }
        return formatter.string(for: name) ?? fallback()
    }

    func transform(_ value: String) -> String { value.uppercased() }
    func finish(_ values: [String]) { onDone?() }
    func fallback() -> String { "" }

    subscript(index: Int) -> String { lookup(index) }
    func lookup(_ index: Int) -> String { "" }

    var computed: String {
        get { fallback() }
        set { configure() }
    }
}

extension Service {
    func extended() {
        configure()
        let other = Repo.make()
        _ = other.load()
    }
}

struct Cache {
    static func build() -> Cache { Cache() }
    func read() -> Int { 0 }
}

enum Logger {
    static func log(_ message: String) {}
}

actor Counter {
    var value = 0
    func increment() { value += 1 }
    func run(service: Service) async {
        increment()
        _ = service.greet(name: "x")
    }
}
