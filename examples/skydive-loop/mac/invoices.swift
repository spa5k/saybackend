// A small native app for the loop to practise on. Nothing in it is real.
//
//   invoices result.json [--moves]
import AppKit
import SwiftUI

let people = ["Aster Labs", "Birch & Co", "Northwind GmbH", "Northwind Ltd", "Orchard Foods", "Pine Street"]

struct Invoice: Identifiable {
  let id: Int
  let customer: String
  let amount: Int
  let status: String
}

struct Field: View {
  let name: String
  @Binding var text: String
  var body: some View {
    VStack(alignment: .leading, spacing: 5) {
      Text(name).font(.headline)
      TextField("", text: $text).textFieldStyle(.roundedBorder).controlSize(.large)
    }
  }
}

struct Page: View {
  @State var rows = (0..<11).map {
    Invoice(id: 2041 - $0, customer: people[$0 % 6], amount: 180 + $0 * 95, status: $0 % 3 == 0 ? "Open" : "Paid")
  }
  @State var open = false
  @State var customer = "Choose a customer"
  @State var item = ""
  @State var hours = ""
  @State var rate = ""
  @State var number = ""
  @State var asksNumber = false
  @State var asksConfirm = false
  @State var banner = CommandLine.arguments.contains("--moves")
  var total: Int { (Int(hours) ?? 0) * (Int(rate) ?? 0) }

  var body: some View {
    VStack(spacing: 0) {
      HStack {
        Text("Acme Invoices").font(.title2.bold())
        Spacer()
        Button("New invoice") { open = true }.controlSize(.large)
      }.padding(16).background(Color(white: 0.93))
      HStack(alignment: .top, spacing: 0) {
        VStack(spacing: 0) {
          ForEach(rows.prefix(12)) { row in
            HStack {
              Text(String(row.id)).frame(width: 70, alignment: .leading)
              Text(row.customer).frame(maxWidth: .infinity, alignment: .leading)
              Text(String(row.amount)).frame(width: 80, alignment: .leading)
              Text(row.status).frame(width: 60, alignment: .leading)
            }.padding(.vertical, 13).padding(.horizontal, 20)
            Divider()
          }
        }.frame(maxWidth: .infinity)
        if open { Divider(); form.frame(width: 460) }
      }
      Spacer(minLength: 0)
    }
    .font(.system(size: 14))
    .frame(width: 1180, height: 740)
    .background(.white)
    .alert("Send an invoice for \(total) to \(customer)?", isPresented: $asksConfirm) {
      Button("Yes, send it") { send() }
      Button("Go back", role: .cancel) {}
    }
  }

  var form: some View {
    VStack(alignment: .leading, spacing: 18) {
      if banner {
        Text("Maintenance tonight at 22:00.").padding(14)
          .frame(maxWidth: .infinity, alignment: .leading).background(.yellow.opacity(0.4))
          .onAppear { DispatchQueue.main.asyncAfter(deadline: .now() + 0.9) { banner = false } }
      }
      VStack(alignment: .leading, spacing: 5) {
        Text("Customer").font(.headline)
        Menu(customer) { ForEach(people, id: \.self) { name in Button(name) { customer = name } } }
          .controlSize(.large)
      }
      Field(name: "Item", text: $item)
      HStack(spacing: 16) {
        Field(name: "Hours", text: $hours)
        Field(name: "Rate", text: $rate)
      }
      if asksNumber {
        Text("This customer needs a PO number.").foregroundStyle(.red).bold()
        Field(name: "PO number", text: $number)
      }
      Text("Total \(total)").font(.title3)
      HStack(spacing: 12) {
        Button("Discard") { open = false }.controlSize(.large)
        Button("Send invoice") { if number.isEmpty { asksNumber = true } else { asksConfirm = true } }
          .controlSize(.large).buttonStyle(.borderedProminent).tint(.green)
      }
    }.padding(24)
  }

  func send() {
    rows.insert(Invoice(id: 2042, customer: customer, amount: total, status: "Sent"), at: 0)
    open = false
    let result: [String: Any] = ["customer": customer, "item": item, "total": total, "po": number, "sent": true]
    let data = try! JSONSerialization.data(withJSONObject: result, options: .sortedKeys)
    try! data.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
  }
}

let application = NSApplication.shared
application.setActivationPolicy(.regular)
application.appearance = NSAppearance(named: .aqua)
let window = NSWindow(
  contentRect: .zero, styleMask: [.titled, .closable], backing: .buffered, defer: false)
window.title = "Acme Invoices"
window.contentView = NSHostingView(rootView: Page())
window.setContentSize(NSSize(width: 1180, height: 740))
window.center()
// Without an Edit menu, cmd+a does nothing in a text field.
let edit = NSMenu(title: "Edit")
edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
let bar = NSMenu()
bar.addItem(NSMenuItem())
bar.addItem(withTitle: "Edit", action: nil, keyEquivalent: "").submenu = edit
application.mainMenu = bar
window.makeKeyAndOrderFront(nil)
application.activate()
application.run()
