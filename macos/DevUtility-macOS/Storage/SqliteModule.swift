import Foundation

/// The `Database` of the Todo tool's JS: `todo.sqlite` in the app's Application Support folder.
@objc(SqliteModule)
final class SqliteModule: NSObject {
  @objc static func requiresMainQueueSetup() -> Bool { false }

  private let queue = DispatchQueue(label: "DevUtility.sqlite")
  private var connection: SqliteConnection?

  @objc func query(
    _ sql: String,
    params: [Any],
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    onConnection(resolve: resolve, reject: reject) { connection in
      try connection.query(sql, params: params)
    }
  }

  @objc func runBatch(
    _ statements: [[String: Any]],
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock
  ) {
    onConnection(resolve: resolve, reject: reject) { connection in
      try connection.runBatch(statements.map(Self.statement))
      return nil
    }
  }

  private func onConnection(
    resolve: @escaping RCTPromiseResolveBlock,
    reject: @escaping RCTPromiseRejectBlock,
    perform: @escaping (SqliteConnection) throws -> Any?
  ) {
    queue.async {
      do {
        resolve(try perform(self.openedConnection()))
      } catch {
        reject("sqlite", error.localizedDescription, error)
      }
    }
  }

  /// A failed open is not remembered, so the next call tries again.
  private func openedConnection() throws -> SqliteConnection {
    if let connection { return connection }

    guard let bundleIdentifier = Bundle.main.bundleIdentifier else {
      throw SqliteError("Couldn't open the database: the app has no bundle identifier.")
    }
    let folder = try FileManager.default
      .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      .appendingPathComponent(bundleIdentifier)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)

    let opened = try SqliteConnection(path: folder.appendingPathComponent("todo.sqlite").path)
    connection = opened
    return opened
  }

  private static func statement(_ fields: [String: Any]) throws -> SqliteStatement {
    guard let sql = fields["sql"] as? String, let params = fields["params"] as? [Any] else {
      throw SqliteError("A statement needs its sql and params.")
    }
    return SqliteStatement(sql: sql, params: params)
  }
}
