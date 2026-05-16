const { createClient } = require("@supabase/supabase-js")

console.log("Starting Supabase test...")

const supabase = createClient(
    "https://tuxfybzambdeeaqjtgkm.supabase.co",
    "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InR1eGZ5YnphbWJkZWVhcWp0Z2ttIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI3OTk4NDYsImV4cCI6MjA4ODM3NTg0Nn0.5jnzVTYGpfhYIAqJYQEPLYfa7jaQZhV5q-KXjTRmp9U"
)

async function testConnection() {

    console.log("Testing database connection...")

    const { data, error } = await supabase
        .from("waste_categories")
        .select("*")

    if (error) {
        console.log("ERROR:", error)
    } else {
        console.log("SUCCESS! Data returned:")
        console.log(data)
    }

}

testConnection()