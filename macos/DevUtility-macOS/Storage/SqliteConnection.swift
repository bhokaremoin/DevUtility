import Foundation
import SQLite3

struct SqliteStatement {
  let sql: String
  /// `String`, `NSNumber` or `NSNull`, as React Native hands them over.
  let params: [Any]
}

struct SqliteError: LocalizedError {
  let errorDescription: String?

  init(_ message: String) {
    errorDescription = message
  }
}

/// One SQLite database file. Not thread safe: use it from a single serial queue.
final class SqliteConnection {
  // Tells SQLite to copy bound text, which Swift only keeps alive for the duration of the call.
  private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

  private var handle: OpaquePointer?

  init(path: String) throws {
    let opened =
      sqlite3_open(path, &handle) == SQLITE_OK
      && sqlite3_exec(handle, "PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL", nil, nil, nil) == SQLITE_OK
    guard opened else {
      let failure = SqliteError("Couldn't open the database at \(path): \(lastErrorMessage)")
      sqlite3_close(handle)
      handle = nil
      throw failure
    }
  }

  deinit {
    sqlite3_close(handle)
  }

  func query(_ sql: String, params: [Any]) throws -> [[String: Any]] {
    let statement = try prepare(SqliteStatement(sql: sql, params: params))
    defer { sqlite3_finalize(statement) }

    var rows: [[String: Any]] = []
    while try step(statement) {
      rows.append(try row(of: statement))
    }
    return rows
  }

  /// Applies every statement or, if one fails, none of them.
  func runBatch(_ statements: [SqliteStatement]) throws {
    try execute("BEGIN IMMEDIATE")
    do {
      for batchStatement in statements {
        let statement = try prepare(batchStatement)
        defer { sqlite3_finalize(statement) }
        while try step(statement) {}
      }
      try execute("COMMIT")
    } catch {
      // SQLite has already rolled back after some errors; the original error is the one to report.
      sqlite3_exec(handle, "ROLLBACK", nil, nil, nil)
      throw error
    }
  }

  private var lastErrorMessage: String {
    String(cString: sqlite3_errmsg(handle))
  }

  private func execute(_ sql: String) throws {
    guard sqlite3_exec(handle, sql, nil, nil, nil) == SQLITE_OK else { throw SqliteError(lastErrorMessage) }
  }

  private func prepare(_ source: SqliteStatement) throws -> OpaquePointer? {
    var statement: OpaquePointer?
    var isWholeSql = false
    let result = source.sql.withCString { sql in
      var tail: UnsafePointer<CChar>?
      let result = sqlite3_prepare_v2(handle, sql, -1, &statement, &tail)
      isWholeSql = tail.map { String(cString: $0).trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } ?? true
      return result
    }

    do {
      guard result == SQLITE_OK else { throw SqliteError(lastErrorMessage) }
      // SQLite compiles only the first statement and would silently drop the rest.
      guard isWholeSql else { throw SqliteError("Only one SQL statement is allowed at a time.") }
      try bind(source.params, to: statement)
    } catch {
      sqlite3_finalize(statement)
      throw error
    }
    return statement
  }

  private func bind(_ params: [Any], to statement: OpaquePointer?) throws {
    let expectedCount = Int(sqlite3_bind_parameter_count(statement))
    guard params.count == expectedCount else {
      throw SqliteError("The statement takes \(expectedCount) parameters, but got \(params.count).")
    }

    for (offset, value) in params.enumerated() {
      let index = Int32(offset + 1)
      let result: Int32
      switch value {
      case let text as String:
        result = sqlite3_bind_text(statement, index, text, -1, Self.transient)
      case let number as NSNumber:
        // Every JavaScript number arrives as a double; whole ones are stored as integers.
        if let integer = Int64(exactly: number.doubleValue) {
          result = sqlite3_bind_int64(statement, index, integer)
        } else {
          result = sqlite3_bind_double(statement, index, number.doubleValue)
        }
      case is NSNull:
        result = sqlite3_bind_null(statement, index)
      default:
        throw SqliteError("A parameter must be text, a number or null.")
      }
      guard result == SQLITE_OK else { throw SqliteError(lastErrorMessage) }
    }
  }

  /// Returns whether the statement produced another row.
  private func step(_ statement: OpaquePointer?) throws -> Bool {
    switch sqlite3_step(statement) {
    case SQLITE_ROW: return true
    case SQLITE_DONE: return false
    default: throw SqliteError(lastErrorMessage)
    }
  }

  private func row(of statement: OpaquePointer?) throws -> [String: Any] {
    var row: [String: Any] = [:]
    for column in 0..<sqlite3_column_count(statement) {
      let name = String(cString: sqlite3_column_name(statement, column))
      switch sqlite3_column_type(statement, column) {
      case SQLITE_INTEGER: row[name] = sqlite3_column_int64(statement, column)
      case SQLITE_FLOAT: row[name] = sqlite3_column_double(statement, column)
      case SQLITE_TEXT: row[name] = String(cString: sqlite3_column_text(statement, column))
      case SQLITE_NULL: row[name] = NSNull()
      default: throw SqliteError("Column \(name) holds binary data, which is not supported.")
      }
    }
    return row
  }
}
