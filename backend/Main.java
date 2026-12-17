
package backend;

import com.sun.net.httpserver.HttpServer;
import com.sun.net.httpserver.HttpExchange;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.io.*;
import java.util.*;

// Interface
interface BudgetOperations {
    void setBudget(double amount);
    double calculateSavings(double spent);
}

// Abstract class
abstract class Expense {
    private String date;
    private String category;
    private double amount;
    private String note;

    public Expense(String date, String category,
                   double amount, String note) {
        this.date = date;
        this.category = category;
        this.amount = amount;
        this.note = note;
    }

    public String getDate() { return date; }
    public String getCategory() { return category; }
    public double getAmount() { return amount; }
    public String getNote() { return note; }
}

// Inheritance
class FoodExpense extends Expense {
    public FoodExpense(String d, double a, String n) {
        super(d, "Food", a, n);
    }
}

class TravelExpense extends Expense {
    public TravelExpense(String d, double a, String n) {
        super(d, "Travel", a, n);
    }
}

class ShoppingExpense extends Expense {
    public ShoppingExpense(String d, double a, String n) {
        super(d, "Shopping", a, n);
    }
}

class EntertainmentExpense extends Expense {
    public EntertainmentExpense(String d, double a, String n) {
        super(d, "Entertainment", a, n);
    }
}

class OtherExpense extends Expense {
    public OtherExpense(String d, double a, String n) {
        super(d, "Others", a, n);
    }
}

// Budget class
class Budget implements BudgetOperations {
    private double monthlyBudget;
    private Map<String, Double> allocations = new LinkedHashMap<>();

    public Budget() {
        for (String category : Main.categories) {
            allocations.put(category, 0.0);
        }
    }

    public void setBudget(double amount) {
        monthlyBudget = amount;
    }

    public double calculateSavings(double spent) {
        return monthlyBudget - spent;
    }

    public double getMonthlyBudget() {
        return monthlyBudget;
    }

    public Map<String, Double> getAllocations() {
        return allocations;
    }

    public void setAllocation(String category, double amount) {
        allocations.put(category, amount);
    }
}

// Main application
public class Main {

    static ArrayList<Expense> expenses = new ArrayList<>();

    static String[] categories = {
        "Food", "Travel", "Shopping",
        "Entertainment", "Others"
    };
    static Budget budget = new Budget();
    
    static final Path DATA_DIR = Paths.get("backend");
    static final Path EXPENSE_FILE = DATA_DIR.resolve("expenses.txt");
    static final Path BUDGET_FILE = DATA_DIR.resolve("budget.txt");

    public static void main(String[] args) throws IOException {

        Files.createDirectories(DATA_DIR);

        loadExpenses();
        loadBudget();

        int port = Integer.parseInt(
    System.getenv().getOrDefault("PORT", "8080")
);

HttpServer server = HttpServer.create(
    new InetSocketAddress(port), 0
);
        server.createContext("/api/health", exchange -> {
            if (!prepare(exchange)) return;
            send(exchange, 200,
                "{\"status\":\"success\",\"message\":\"Java backend is running!\"}");
        });

        server.createContext("/api/expenses", exchange -> {
            if (!prepare(exchange)) return;

            if (exchange.getRequestMethod().equals("GET")) {
                send(exchange, 200, expensesToJson());
            }
            else if (exchange.getRequestMethod().equals("POST")) {
                Map<String, String> data = readForm(exchange);

                String date = data.getOrDefault("date", "");
                String category = data.getOrDefault("category", "");
                String note = data.getOrDefault("note", "");

                double amount;

                try {
                    amount = Double.parseDouble(
                        data.getOrDefault("amount", "0")
                    );
                } catch (NumberFormatException e) {
                    send(exchange, 400, "{\"error\":\"Invalid amount\"}");
                    return;
                }

                if (date.isBlank() || amount <= 0 ||
                    !Arrays.asList(categories).contains(category)) {
                    send(exchange, 400,
                        "{\"error\":\"Please enter valid expense details\"}");
                    return;
                }

                Expense expense = createExpense(
                    date, category, amount, note
                );

                expenses.add(expense);
                saveExpenses();

                send(exchange, 200,
                    "{\"message\":\"Expense saved successfully\"}");
            }
            else {
                send(exchange, 405, "{\"error\":\"Method not allowed\"}");
            }
        });

        server.createContext("/api/budget", exchange -> {
            if (!prepare(exchange)) return;

            if (exchange.getRequestMethod().equals("GET")) {
                send(exchange, 200, budgetToJson());
            }
            else if (exchange.getRequestMethod().equals("POST")) {
                Map<String, String> data = readForm(exchange);

                try {
                    double monthly = Double.parseDouble(
                        data.getOrDefault("monthlyBudget", "0")
                    );

                    Map<String, Double> newAllocations =
                        new LinkedHashMap<>();

                    double total = 0;

                    for (String category : categories) {
                        double value = Double.parseDouble(
                            data.getOrDefault(category, "0")
                        );

                        if (value < 0) {
                            send(exchange, 400,
                                "{\"error\":\"Invalid allocation\"}");
                            return;
                        }

                        newAllocations.put(category, value);
                        total += value;
                    }

                    if (monthly <= 0 || total > monthly) {
                        send(exchange, 400,
                            "{\"error\":\"Invalid budget allocation\"}");
                        return;
                    }

                    budget.setBudget(monthly);

                    for (String category : categories) {
                        budget.setAllocation(
                            category, newAllocations.get(category)
                        );
                    }

                    saveBudget();

                    send(exchange, 200,
                        "{\"message\":\"Budget saved successfully\"}");

                } catch (NumberFormatException e) {
                    send(exchange, 400,
                        "{\"error\":\"Enter valid budget amounts\"}");
                }
            }
            else {
                send(exchange, 405, "{\"error\":\"Method not allowed\"}");
            }
        });

        server.start();

        System.out.println("================================");
        System.out.println("STUDENT EXPENSE TRACKER");
        System.out.println("Java Backend Started!");
        System.out.println("http://localhost:8080");
        System.out.println("================================");
    }

    static boolean prepare(HttpExchange exchange) throws IOException {
        exchange.getResponseHeaders().set(
            "Access-Control-Allow-Origin", "*"
        );
        exchange.getResponseHeaders().set(
            "Access-Control-Allow-Methods", "GET, POST, OPTIONS"
        );
        exchange.getResponseHeaders().set(
            "Access-Control-Allow-Headers", "Content-Type"
        );

        if (exchange.getRequestMethod().equals("OPTIONS")) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return false;
        }

        return true;
    }

    static void send(HttpExchange exchange, int status,
                     String response) throws IOException {
        exchange.getResponseHeaders().set(
            "Content-Type", "application/json; charset=UTF-8"
        );

        byte[] bytes = response.getBytes(StandardCharsets.UTF_8);

        exchange.sendResponseHeaders(status, bytes.length);

        try (OutputStream output = exchange.getResponseBody()) {
            output.write(bytes);
        }
    }

    static Map<String, String> readForm(HttpExchange exchange)
            throws IOException {

        String body = new String(
            exchange.getRequestBody().readAllBytes(),
            StandardCharsets.UTF_8
        );

        Map<String, String> result = new HashMap<>();

        for (String pair : body.split("&")) {
            String[] parts = pair.split("=", 2);

            String key = URLDecoder.decode(
                parts[0], StandardCharsets.UTF_8
            );

            String value = parts.length > 1
                ? URLDecoder.decode(parts[1], StandardCharsets.UTF_8)
                : "";

            result.put(key, value);
        }

        return result;
    }

    static Expense createExpense(String date, String category,
                                 double amount, String note) {

        switch (category) {
            case "Food":
                return new FoodExpense(date, amount, note);
            case "Travel":
                return new TravelExpense(date, amount, note);
            case "Shopping":
                return new ShoppingExpense(date, amount, note);
            case "Entertainment":
                return new EntertainmentExpense(date, amount, note);
            default:
                return new OtherExpense(date, amount, note);
        }
    }

    static String escape(String value) {
        return value.replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\n", "\\n")
                    .replace("\r", "");
    }

    static String expensesToJson() {
        StringBuilder json = new StringBuilder("[");

        for (int i = 0; i < expenses.size(); i++) {
            Expense e = expenses.get(i);

            if (i > 0) json.append(",");

            json.append("{")
                .append("\"date\":\"").append(escape(e.getDate())).append("\",")
                .append("\"category\":\"").append(escape(e.getCategory())).append("\",")
                .append("\"amount\":").append(e.getAmount()).append(",")
                .append("\"note\":\"").append(escape(e.getNote())).append("\"")
                .append("}");
        }

        return json.append("]").toString();
    }

    static String budgetToJson() {
        StringBuilder json = new StringBuilder();

        json.append("{\"monthlyBudget\":")
            .append(budget.getMonthlyBudget())
            .append(",\"allocations\":{");

        int i = 0;

        for (String category : categories) {
            if (i++ > 0) json.append(",");

            json.append("\"").append(category).append("\":")
                .append(budget.getAllocations().get(category));
        }

        return json.append("}}").toString();
    }

    static void saveExpenses() {
        try (BufferedWriter writer =
                 Files.newBufferedWriter(EXPENSE_FILE)) {

            for (Expense e : expenses) {
                String encodedNote = Base64.getEncoder().encodeToString(
                    e.getNote().getBytes(StandardCharsets.UTF_8)
                );

                writer.write(
                    e.getDate() + "\t" + e.getCategory() + "\t" +
                    e.getAmount() + "\t" + encodedNote
                );

                writer.newLine();
            }

        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    static void loadExpenses() {
        if (!Files.exists(EXPENSE_FILE)) return;

        try {
            for (String line : Files.readAllLines(EXPENSE_FILE)) {
                String[] parts = line.split("\t", -1);

                if (parts.length == 4) {
                    String note = new String(
                        Base64.getDecoder().decode(parts[3]),
                        StandardCharsets.UTF_8
                    );

                    expenses.add(createExpense(
                        parts[0], parts[1],
                        Double.parseDouble(parts[2]), note
                    ));
                }
            }
        } catch (Exception e) {
            System.out.println("Could not load expense data.");
        }
    }

    static void saveBudget() {
        try (BufferedWriter writer =
                 Files.newBufferedWriter(BUDGET_FILE)) {

            writer.write(Double.toString(budget.getMonthlyBudget()));
            writer.newLine();

            for (String category : categories) {
                writer.write(category + "=" +
                    budget.getAllocations().get(category));
                writer.newLine();
            }

        } catch (IOException e) {
            e.printStackTrace();
        }
    }

    static void loadBudget() {
        if (!Files.exists(BUDGET_FILE)) return;

        try {
            List<String> lines = Files.readAllLines(BUDGET_FILE);

            if (!lines.isEmpty()) {
                budget.setBudget(Double.parseDouble(lines.get(0)));
            }

            for (int i = 1; i < lines.size(); i++) {
                String[] parts = lines.get(i).split("=", 2);

                if (parts.length == 2) {
                    budget.setAllocation(
                        parts[0], Double.parseDouble(parts[1])
                    );
                }
            }

        } catch (Exception e) {
            System.out.println("Could not load budget data.");
        }
    }
}
