import XCTest

final class TodoTaskTests: XCTestCase {
  private static let tuesday = "2027-01-05T11:20:00"
  private static let wednesday = "2027-01-06T11:20:00"

  private var app: XCUIApplication!
  private var todo: TodoPanel!

  override func setUp() {
    continueAfterFailure = false
    open(AppLauncher.launchFresh(now: Self.tuesday))
  }

  override func tearDown() {
    app.terminate()
  }

  private func open(_ launchedApp: XCUIApplication) {
    app = launchedApp
    todo = TodoPanel(app: app).open()
  }

  // MARK: - Adding

  func test_theAddFieldShowsWhatItUnderstoodAndAPartCanBeMadePlainAgain() {
    todo.typeInAddField("Call bank tomorrow 3pm for 30m #work")
    Wait.until("four parts are shown") { self.todo.partLabels == ["Tomorrow", "15:00", "30 min", "Work"] }

    todo.clickPart(0)
    Wait.until("tomorrow is text again") { self.todo.partLabels == ["Today 15:00", "30 min", "Work"] }
    todo.waitUntilAddFieldIsFocused()

    todo.press(.return)
    todo.waitForTitles(in: .planned, ["Call bank tomorrow"])
    XCTAssertEqual(todo.details(0, in: .planned), "15:00 to 15:30, Work")
    XCTAssertEqual(todo.addText, "")
    XCTAssertTrue(todo.isAddFieldFocused, "the next task cannot be typed straight away")
  }

  func test_aTaskForAnotherDaySaysWhereItWent() {
    todo.add("Call bank tomorrow 3pm")
    XCTAssertEqual(todo.addHint, "Added to Wed 6 Jan, 15:00.")
    XCTAssertTrue(todo.emptyDayText.exists)
  }

  func test_aTaskWithoutADayIsListedUnderNoDate() {
    todo.add("Sort photos #personal")
    todo.waitForTitles(in: .undated, ["Sort photos"])
    XCTAssertEqual(todo.details(0, in: .undated), "Personal")
  }

  func test_aRepeatingTaskComesBackTheNextDay() {
    todo.add("Take vitamins every day")
    todo.waitForTitles(in: .planned, ["Take vitamins"])
    XCTAssertEqual(todo.details(0, in: .planned), "Work, Every day")
    todo.tick(0, in: .planned)
    Wait.until("the task is done") { self.todo.isDone(0, in: .planned) }

    open(AppLauncher.relaunchKeepingData(app, now: Self.wednesday))
    todo.waitForTitles(in: .planned, ["Take vitamins"])
    XCTAssertFalse(todo.isDone(0, in: .planned), "the next day's task is done already")
  }

  func test_aLineWithoutATitleIsRefusedAndKept() {
    todo.typeInAddField("tomorrow 3pm")
    todo.press(.return)
    Wait.until("a message is shown") { self.todo.addMessage.exists }
    XCTAssertEqual(todo.addMessage.displayedText, "Type a title for the task.")
    XCTAssertEqual(todo.addText, "tomorrow 3pm")
  }

  // MARK: - Ticking

  func test_aTickedTaskMovesLastAndStaysDoneAfterARelaunch() {
    todo.add("Call bank today")
    todo.add("Buy paper today")
    todo.waitForTitles(in: .planned, ["Call bank", "Buy paper"])
    todo.tick(0, in: .planned)
    todo.waitForTitles(in: .planned, ["Buy paper", "Call bank"])
    XCTAssertTrue(todo.isDone(1, in: .planned))
    XCTAssertFalse(todo.isDone(0, in: .planned))

    open(AppLauncher.relaunchKeepingData(app, now: Self.tuesday))
    todo.waitForTitles(in: .planned, ["Buy paper", "Call bank"])
    XCTAssertTrue(todo.isDone(1, in: .planned))

    todo.tick(1, in: .planned)
    todo.waitForTitles(in: .planned, ["Call bank", "Buy paper"])
    XCTAssertFalse(todo.isDone(0, in: .planned))
  }

  // MARK: - Overdue

  func test_yesterdaysTaskIsOverdueUntilItIsMovedToToday() {
    todo.add("Send invoice today")
    todo.waitForTitles(in: .planned, ["Send invoice"])

    open(AppLauncher.relaunchKeepingData(app, now: Self.wednesday))
    todo.waitForTitles(in: .overdue, ["Send invoice"])
    XCTAssertEqual(todo.details(0, in: .overdue), "Tue 5 Jan, Work")
    XCTAssertEqual(todo.titles(in: .planned), [])

    todo.moveAllToToday()
    todo.waitForTitles(in: .planned, ["Send invoice"])
    XCTAssertEqual(todo.titles(in: .overdue), [])
  }

  func test_atMidnightAnOpenPanelMovesTodaysTaskToOverdue() {
    todo.add("Send invoice today")
    todo.waitForTitles(in: .planned, ["Send invoice"])

    open(AppLauncher.relaunchKeepingData(app, now: "2027-01-05T23:59:40"))
    XCTAssertEqual(todo.titles(in: .planned), ["Send invoice"], "midnight passed before the panel was open")
    todo.waitForTitles(in: .overdue, ["Send invoice"], timeout: 30)
    XCTAssertEqual(todo.titles(in: .planned), [])
  }

  // MARK: - Errors

  func test_aDatabaseThatCannotBeOpenedIsReportedInsteadOfAnEmptyList() {
    app.terminate()
    open(AppLauncher.launchFresh(now: Self.tuesday, extraArguments: ["--e2e-break-todo-database"]))
    Wait.until("the error is shown") { self.todo.errorMessage.exists }
    XCTAssertTrue(todo.errorMessage.displayedText.contains("Couldn't open the database"), todo.errorMessage.displayedText)
    XCTAssertFalse(todo.emptyDayText.exists, "the broken database looks like an empty day")

    todo.typeInAddField("Call bank")
    todo.press(.return)
    todo.tryAgain()
    Wait.until("the error is shown again") { self.todo.errorMessage.exists }
    XCTAssertEqual(todo.addText, "Call bank")
  }
}
