import { connectDB, mongoose } from "../db/index.js";
import { runAttendanceReminders } from "../utils/reminder-runner.js";

/** One-off / cron entry point. The API server also runs this every minute on its own. */
async function run() {
  await connectDB();
  const summary = await runAttendanceReminders();
  console.log(`Reminders: ${summary.created} created, ${summary.emailed} emailed across ${summary.organizations} organization(s).`);
  await mongoose.disconnect();
}
void run().catch(async (error) => { console.error(error); await mongoose.disconnect(); process.exitCode = 1; });
