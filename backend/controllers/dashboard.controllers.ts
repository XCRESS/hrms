import type { Response } from 'express';
import Attendance from '../models/Attendance.model.js';
import Employee from '../models/Employee.model.js';
import Leave from '../models/Leave.model.js';
import Help from '../models/Help.model.js';
import RegularizationRequest from '../models/Regularization.model.js';
import Expense from '../models/Expense.model.js';
import Holiday from '../models/Holiday.model.js';
import { getISTNow, getISTDayBoundaries } from '../utils/timezone.js';
import AlertService from '../services/alertService.js';
import { classifyDay, getHolidayMap, getRules } from '../services/workCalendar.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import type { IAuthRequest } from '../types/index.js';

interface EmployeeSummary {
  name: string;
  employeeId: string;
}

export const getAdminDashboardSummary = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const today = getISTNow();
  const { startOfDay: startOfToday, endOfDay: endOfToday } = getISTDayBoundaries();

  const [
    allEmployees,
    attendanceRecords,
    approvedLeaves,
    pendingLeaves,
    pendingHelp,
    pendingRegularizations,
    pendingExpenses,
    upcomingHolidays,
    holidays,
  ] = await Promise.all([
    Employee.find({ isActive: true }).select('_id firstName lastName employeeId department').lean(),
    Attendance.find({ date: { $gte: startOfToday.toJSDate(), $lte: endOfToday.toJSDate() } })
      .select('employee status checkIn')
      .lean(),
    Leave.find({
      status: 'approved',
      startDate: { $lte: endOfToday.toJSDate() },
      endDate: { $gte: startOfToday.toJSDate() }
    })
      .select('employee')
      .lean(),
    Leave.countDocuments({ status: 'pending' }),
    Help.countDocuments({ status: 'pending' }),
    RegularizationRequest.countDocuments({ status: 'pending' }),
    Expense.countDocuments({ status: 'pending' }),
    Holiday.countDocuments({ date: { $gte: startOfToday.toJSDate() } }),
    getHolidayMap(today, today)
  ]);

  const attendanceMap = new Map<string, typeof attendanceRecords[0]>();
  const leaveMap = new Set<string>();

  attendanceRecords.forEach(record => {
    if (record.employee) attendanceMap.set(record.employee.toString(), record);
  });

  approvedLeaves.forEach(leave => {
    const employeeId = leave.employee?.toString();
    if (employeeId) {
      leaveMap.add(employeeId);
    }
  });

  const departments = [...new Set(allEmployees.map((e) => e.department || ''))];
  const rulesByDepartment = await Promise.all(departments.map((d) => getRules(d || null)));
  const workingDayByDepartment = new Map(
    departments.map((d, i) => [d, classifyDay(today, rulesByDepartment[i]!, holidays).type === 'working'])
  );

  let presentToday = 0;
  const presentEmployees: EmployeeSummary[] = [];
  const absentEmployees: EmployeeSummary[] = [];

  allEmployees.forEach(employee => {
    const empId = (employee._id as { toString(): string }).toString();
    const attendanceRecord = attendanceMap.get(empId);
    const isOnLeave = leaveMap.has(empId);

    if (attendanceRecord && (attendanceRecord.status === 'present' || attendanceRecord.checkIn)) {
      presentToday++;
      presentEmployees.push({
        name: `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
        employeeId: employee.employeeId || 'N/A'
      });
    } else if (!isOnLeave && workingDayByDepartment.get(employee.department || '')) {
      absentEmployees.push({
        name: `${employee.firstName || ''} ${employee.lastName || ''}`.trim(),
        employeeId: employee.employeeId || 'N/A'
      });
    }
  });

  const totalPendingRequests = pendingLeaves + pendingHelp + pendingRegularizations + pendingExpenses;

  res.status(200).json({
    success: true,
    data: {
      presentToday,
      absentToday: absentEmployees.length,
      totalPendingRequests,
      upcomingHolidays,
      absentEmployees,
      presentEmployees
    }
  });
});

export const getTodayAlerts = asyncHandler(async (req: IAuthRequest, res: Response) => {
  const alerts = await AlertService.getTodayAlerts();

  res.status(200).json({
    success: true,
    data: {
      alerts,
      count: alerts.length
    }
  });
});
