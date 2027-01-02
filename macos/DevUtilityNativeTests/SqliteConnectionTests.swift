import XCTest

final class SqliteConnectionTests: XCTestCase {
  private var folder: URL!
  private var path: String { folder.appendingPathComponent("todo.sqlite").path }

  override func setUpWithError() throws {
    folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
  }

  override func tearDownWithError() throws {
    try FileManager.default.removeItem(at: folder)
  }

  private func openWithNotesTable() throws -> SqliteConnection {
    let connection = try SqliteConnection(path: path)
    try connection.runBatch([SqliteStatement(sql: "CREATE TABLE notes (body TEXT, length INTEGER, ratio REAL)", params: [])])
    return connection
  }

  private func insert(_ body: Any, _ length: Any = NSNull(), _ ratio: Any = NSNull()) -> SqliteStatement {
    SqliteStatement(sql: "INSERT INTO notes (body, length, ratio) VALUES (?, ?, ?)", params: [body, length, ratio])
  }

  private func rows(_ connection: SqliteConnection) throws -> [[String: Any]] {
    try connection.query("SELECT body, length, ratio FROM notes", params: [])
  }

  func test_aBatchWhoseSecondStatementFailsWritesNothing() throws {
    let connection = try openWithNotesTable()

    XCTAssertThrowsError(
      try connection.runBatch([insert("first"), SqliteStatement(sql: "INSERT INTO missing VALUES (1)", params: [])])
    ) { error in
      XCTAssertTrue(error.localizedDescription.contains("no such table: missing"), error.localizedDescription)
    }

    XCTAssertEqual(try rows(connection).count, 0)
    try connection.runBatch([insert("next")])
    XCTAssertEqual(try rows(connection).count, 1)
  }

  func test_textAndNullRoundTrip() throws {
    let connection = try openWithNotesTable()

    try connection.runBatch([insert("Café ☕ 'quoted'")])

    let row = try XCTUnwrap(rows(connection).first)
    XCTAssertEqual(row["body"] as? String, "Café ☕ 'quoted'")
    XCTAssertTrue(row["length"] is NSNull)
  }

  // React Native hands every JavaScript number over as a double.
  func test_wholeNumbersComeBackAsIntegers() throws {
    let connection = try openWithNotesTable()

    try connection.runBatch([insert(NSNumber(value: 90.0), NSNumber(value: 45.0), NSNumber(value: 1.5))])

    let row = try XCTUnwrap(rows(connection).first)
    XCTAssertEqual(row["body"] as? String, "90")
    XCTAssertTrue(row["length"] is Int64, "\(type(of: row["length"]!))")
    XCTAssertEqual(row["length"] as? Int64, 45)
    XCTAssertEqual(row["ratio"] as? Double, 1.5)
  }

  func test_dataIsThereAfterReopening() throws {
    try openWithNotesTable().runBatch([insert("kept")])

    let reopened = try SqliteConnection(path: path)

    XCTAssertEqual(try rows(reopened).first?["body"] as? String, "kept")
  }

  func test_everyConnectionEnforcesForeignKeysAndLogsAhead() throws {
    let connection = try SqliteConnection(path: path)

    XCTAssertEqual(try connection.query("PRAGMA foreign_keys", params: []).first?["foreign_keys"] as? Int64, 1)
    XCTAssertEqual(try connection.query("PRAGMA journal_mode", params: []).first?["journal_mode"] as? String, "wal")
  }

  func test_openingAFolderThrowsAReadableMessage() {
    XCTAssertThrowsError(try SqliteConnection(path: folder.path)) { error in
      XCTAssertEqual(
        error.localizedDescription,
        "Couldn't open the database at \(folder.path): unable to open database file"
      )
    }
  }

  func test_aWrongNumberOfParametersIsRefused() throws {
    let connection = try openWithNotesTable()

    XCTAssertThrowsError(try connection.query("SELECT * FROM notes WHERE body = ?", params: [])) { error in
      XCTAssertEqual(error.localizedDescription, "The statement takes 1 parameters, but got 0.")
    }
  }

  func test_aSecondStatementInOneStringIsRefusedRatherThanIgnored() throws {
    let connection = try openWithNotesTable()

    XCTAssertThrowsError(
      try connection.runBatch([SqliteStatement(sql: "DELETE FROM notes; DELETE FROM notes", params: [])])
    ) { error in
      XCTAssertEqual(error.localizedDescription, "Only one SQL statement is allowed at a time.")
    }
  }

  func test_aValueSqliteCannotStoreIsRefused() throws {
    let connection = try openWithNotesTable()

    XCTAssertThrowsError(try connection.runBatch([insert(["not", "text"])])) { error in
      XCTAssertEqual(error.localizedDescription, "A parameter must be text, a number or null.")
    }
  }
}
