import Foundation
import StoreKit
#if os(visionOS)
import UIKit
#endif

// Provide an authenticated transport that succeeds only after server commit.
@MainActor
final class AppleStore {
    enum Failure: Error { case unverified, wrongAccount, unsupported }
    enum Outcome { case delivered, pending, cancelled }
    typealias Delivery = @Sendable (String) async throws -> Void
    private let account: UUID
    private let catalog: Set<String>
    private let send: Delivery
    private var listener: Task<Void, Never>?

    init(account: UUID, products: Set<String>, send: @escaping Delivery) {
        self.account = account
        self.catalog = products
        self.send = send
    }

    func products() async throws -> [Product] {
        try await Product.products(for: catalog)
    }

    private func deliver(_ result: VerificationResult<Transaction>, finish: Bool) async throws {
        guard case .verified(let transaction) = result else { throw Failure.unverified }
        guard transaction.appAccountToken == account else { throw Failure.wrongAccount }
        guard catalog.contains(transaction.productID) else { throw Failure.unsupported }
        try Task.checkCancellation()
        try await send(result.jwsRepresentation)
        try Task.checkCancellation()
        if finish { await transaction.finish() }
    }

    func start(onFailure: @escaping @MainActor (Error) -> Void) {
        listener?.cancel()
        listener = Task { [weak self] in
            for await update in Transaction.updates {
                guard let self, !Task.isCancelled else { return }
                do { try await self.deliver(update, finish:true) }
                catch { onFailure(error) }
            }
        }
    }

    func stop() { listener?.cancel(); listener = nil }

    func recover(onFailure: (Error) -> Void) async {
        for await item in Transaction.unfinished {
            do { try await deliver(item, finish:true) }
            catch { onFailure(error) }
        }
        for await item in Transaction.currentEntitlements {
            do { try await deliver(item, finish:false) }
            catch { onFailure(error) }
        }
    }

    #if os(visionOS)
    weak var scene: UIWindowScene?
    #endif

    func buy(_ product: Product) async throws -> Outcome {
        guard catalog.contains(product.id), product.type == .nonConsumable || product.type == .autoRenewable
        else { throw Failure.unsupported }
        #if os(visionOS)
        guard let scene else { throw Failure.unsupported }
        let outcome = try await product.purchase(confirmIn:scene,options:[.appAccountToken(account)])
        #else
        let outcome = try await product.purchase(options:[.appAccountToken(account)])
        #endif
        switch outcome {
        case .success(let result):
            try await deliver(result, finish:true)
            return .delivered
        case .pending: return .pending
        case .userCancelled: return .cancelled
        @unknown default: throw Failure.unsupported
        }
    }
}
