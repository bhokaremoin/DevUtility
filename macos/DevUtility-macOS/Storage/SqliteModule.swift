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

    let opened = try SqliteConnection(path: Self.databaseFile().path)
    connection = opened
    return opened
  }

  /// Creates the folder it is in, but not the file.
  private static func databaseFile() throws -> URL {
    guard let bundleIdentifier = Bundle.main.bundleIdentifier else {
      throw SqliteError("Couldn't open the database: the app has no bundle identifier.")
    }
    let folder = try FileManager.default
      .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      .appendingPathComponent(bundleIdentifier)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    return folder.appendingPathComponent("todo.sqlite")
  }

  /// Call before the database is opened.
  @objc static func deleteDatabaseForE2E() {
    do {
      let path = try databaseFile().path
      // SQLite keeps the latest changes in files of its own beside the database.
      for file in [path, path + "-wal", path + "-shm"] where FileManager.default.fileExists(atPath: file) {
        try FileManager.default.removeItem(atPath: file)
      }
    } catch {
      NSLog("[DevUtility] E2E database reset failed: \(error)")
    }
  }

  /// Puts a folder where the database file belongs, so that it cannot be opened.
  @objc static func breakDatabaseForE2E() {
    deleteDatabaseForE2E()
    do {
      try FileManager.default.createDirectory(at: databaseFile(), withIntermediateDirectories: false)
    } catch {
      NSLog("[DevUtility] E2E database could not be broken: \(error)")
    }
  }

  private static func statement(_ fields: [String: Any]) throws -> SqliteStatement {
    guard let sql = fields["sql"] as? String, let params = fields["params"] as? [Any] else {
      throw SqliteError("A statement needs its sql and params.")
    }
    return SqliteStatement(sql: sql, params: params)
  }
}
