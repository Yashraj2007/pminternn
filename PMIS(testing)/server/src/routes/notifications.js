const express = require("express")
const router = express.Router()
const NotificationService = require("../services/notificationService")
const authMiddleware = require("../middlewares/authMiddleware")
const logger = require("../logger/logger")

const notificationService = new NotificationService()

// Send manual SMS notification
router.post("/sms/send", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" })
    }

    const { to, message, templateData } = req.body

    if (!to || !message) {
      return res.status(400).json({ error: "Phone number and message are required" })
    }

    const result = await notificationService.sendSMS(to, message, templateData)

    if (result.success) {
      res.json({
        success: true,
        message: "SMS sent successfully",
        sid: result.sid,
      })
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
      })
    }
  } catch (error) {
    logger.error("Error sending SMS:", error)
    res.status(500).json({ error: "Failed to send SMS" })
  }
})

// Send bulk SMS notifications
router.post("/sms/bulk", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" })
    }

    const { recipients, message, templateData } = req.body

    if (!Array.isArray(recipients) || !message) {
      return res.status(400).json({ error: "Recipients array and message are required" })
    }

    const results = await notificationService.sendBulkSMS(recipients, message, templateData)

    const successCount = results.filter((r) => r.success).length
    const failureCount = results.length - successCount

    res.json({
      success: true,
      message: `Bulk SMS completed: ${successCount} sent, ${failureCount} failed`,
      results,
      summary: {
        total: results.length,
        successful: successCount,
        failed: failureCount,
      },
    })
  } catch (error) {
    logger.error("Error sending bulk SMS:", error)
    res.status(500).json({ error: "Failed to send bulk SMS" })
  }
})

// Trigger n8n workflow manually
router.post("/n8n/trigger", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" })
    }

    const { workflowType, data } = req.body

    if (!workflowType) {
      return res.status(400).json({ error: "workflowType is required" })
    }

    const result = await notificationService.triggerN8nWorkflow(workflowType, data)

    if (result.success) {
      res.json({
        success: true,
        message: "n8n workflow triggered successfully",
        response: result.response,
      })
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
      })
    }
  } catch (error) {
    logger.error("Error triggering n8n workflow:", error)
    res.status(500).json({ error: "Failed to trigger n8n workflow" })
  }
})

// Update Google Sheets manually
router.post("/sheets/update", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" })
    }

    const { data, sheetName } = req.body

    if (!data) {
      return res.status(400).json({ error: "Data is required" })
    }

    const result = await notificationService.updateGoogleSheet(data, sheetName)

    if (result.success) {
      res.json({
        success: true,
        message: "Google Sheets updated successfully",
        updatedRows: result.updatedRows,
      })
    } else {
      res.status(400).json({
        success: false,
        error: result.error,
      })
    }
  } catch (error) {
    logger.error("Error updating Google Sheets:", error)
    res.status(500).json({ error: "Failed to update Google Sheets" })
  }
})

// Get notification statistics
router.get("/stats", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" })
    }

    const { startDate, endDate } = req.query

    if (!startDate || !endDate) {
      return res.status(400).json({ error: "startDate and endDate are required" })
    }

    const stats = await notificationService.getNotificationStats(startDate, endDate)

    res.json({
      success: true,
      period: { startDate, endDate },
      stats,
    })
  } catch (error) {
    logger.error("Error getting notification stats:", error)
    res.status(500).json({ error: "Failed to get notification stats" })
  }
})

// Test notification services
router.post("/test", authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== "admin") {
      return res.status(403).json({ error: "Admin access required" })
    }

    const { service, testData } = req.body
    const results = {}

    if (service === "sms" || service === "all") {
      const testPhone = testData?.phone || "+919999999999"
      const smsResult = await notificationService.sendSMS(
        testPhone,
        "Test SMS from PMIS SmartMatch+ system. Time: {{timestamp}}",
        { timestamp: new Date().toISOString() },
      )
      results.sms = smsResult
    }

    if (service === "n8n" || service === "all") {
      const n8nResult = await notificationService.triggerN8nWorkflow("test", {
        message: "Test workflow trigger",
        timestamp: new Date().toISOString(),
      })
      results.n8n = n8nResult
    }

    if (service === "sheets" || service === "all") {
      const sheetsResult = await notificationService.updateGoogleSheet(
        {
          applicationId: "TEST-" + Date.now(),
          candidateName: "Test Candidate",
          candidateEmail: "test@example.com",
          candidatePhone: "+919999999999",
          internshipTitle: "Test Internship",
          companyName: "Test Company",
          status: "test",
          appliedAt: new Date().toISOString(),
          stipend: "10000",
          location: "Test Location",
        },
        "Test_Data",
      )
      results.sheets = sheetsResult
    }

    res.json({
      success: true,
      message: "Notification services tested",
      results,
    })
  } catch (error) {
    logger.error("Error testing notification services:", error)
    res.status(500).json({ error: "Failed to test notification services" })
  }
})

module.exports = router
