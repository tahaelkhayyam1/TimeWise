'use client';
import { useUser, useAuth, useFirestore, useMemoFirebase } from '@/firebase';
import { initiateEmailSignIn } from '@/firebase/non-blocking-login';
import {
  addDocumentNonBlocking,
  deleteDocumentNonBlocking,
  setDocumentNonBlocking,
} from '@/firebase/non-blocking-updates';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  LogIn,
  LogOut,
  Clock,
  Briefcase,
  Trash2,
  FileDown,
  Printer,
  CalendarDays,
  Plus,
  Pencil,
  CalendarPlus,
  Coffee,
} from 'lucide-react';
import {
  collection,
  doc,
  serverTimestamp,
  Timestamp,
  query,
  where,
  orderBy,
  deleteDoc,
  updateDoc,
} from 'firebase/firestore';
import { useCollection } from '@/firebase/firestore/use-collection';
import {
  format,
  formatDuration,
  intervalToDuration,
  startOfWeek,
  endOfWeek,
  isWithinInterval,
  startOfDay,
  endOfDay,
  getDay,
  parseISO,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isWeekend,
  addMilliseconds,
} from 'date-fns';
import { useMemo, useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import Link from 'next/link';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Calendar } from '@/components/ui/calendar';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Label } from '@/components/ui/label';
import { useDataSeeder } from '@/lib/seed';
import { QuoteCard } from '@/components/QuoteCard';
import { ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Pie, PieChart, Cell } from "recharts";

const manualEntrySchema = z.object({
  dateTime: z.string().min(1, 'Date and time are required'),
  type: z.enum(['CHECK_IN', 'CHECK_OUT']),
  reason: z.string().optional(),
});

type ManualEntryForm = z.infer<typeof manualEntrySchema>;

const editEntrySchema = z.object({
  timestamp: z.date(),
  reason: z.string().optional(),
});

type EditEntryForm = z.infer<typeof editEntrySchema>;

export default function Home() {
  const { user, isUserLoading } = useUser();
  const isSeeding = useDataSeeder();

  if (isUserLoading || isSeeding) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        Loading...
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return <Dashboard />;
}

function AuthPage() {
  const auth = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = () => {
    initiateEmailSignIn(auth, email, password);
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4">
      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center">
          <CardTitle className="text-3xl font-bold flex items-center justify-center gap-2">
            <Clock className="w-8 h-8 text-primary" />
            Time Tracker
          </CardTitle>
          <CardDescription>
            Sign in to your account to track your work hours
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Button onClick={handleLogin} className="w-full">
            <LogIn className="mr-2 h-4 w-4" /> Sign In
          </Button>
          <div className="text-center text-sm text-muted-foreground">
            Don't have an account?{' '}
            <Link href="/register" className="text-primary hover:underline">
              Register now
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function Dashboard() {
  const auth = useAuth();
  const firestore = useFirestore();
  const { user } = useUser();
  const [checkInTime, setCheckInTime] = useState<Date | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());
  const [editingEntry, setEditingEntry] = useState<any | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [leaveDate, setLeaveDate] = useState<Date | undefined>(new Date());

  const manualForm = useForm<ManualEntryForm>({
    resolver: zodResolver(manualEntrySchema),
    defaultValues: {
      type: 'CHECK_IN',
      reason: '',
      dateTime: '',
    },
  });

  const editForm = useForm<EditEntryForm>({
    resolver: zodResolver(editEntrySchema),
  });

  useEffect(() => {
    if (editingEntry && editingEntry.timestamp) {
      editForm.reset({
        timestamp: editingEntry.timestamp.toDate(),
        reason: editingEntry.reason || '',
      });
    }
  }, [editingEntry, editForm]);

  const holidaysRef = useMemoFirebase(
    () => collection(firestore, 'holidays'),
    [firestore]
  );
  const { data: holidaysData } = useCollection<{ id: string, date: string; name: string }>(
    holidaysRef
  );
  const holidays = useMemo(
    () => holidaysData?.map((h) => h.date) || [],
    [holidaysData]
  );

  const getRequiredHoursForDay = (date: Date) => {
    const dateStr = format(date, 'yyyy-MM-dd');
    if (isWeekend(date) || holidays.includes(dateStr)) {
      return 0;
    }
    const dayOfWeek = getDay(date); // Sunday is 0, Monday is 1
    if (dayOfWeek >= 1 && dayOfWeek <= 4) {
      // Monday to Thursday
      return 8.5;
    }
    if (dayOfWeek === 5) {
      // Friday
      return 7.5;
    }
    return 0; // Weekend
  };

  const requiredHoursToday = useMemo(
    () => getRequiredHoursForDay(new Date()),
    [currentTime, holidays]
  );

  const timeEntriesRef = useMemoFirebase(
    () =>
      user
        ? query(
            collection(firestore, 'users', user.uid, 'time_entries'),
            orderBy('timestamp', 'desc')
          )
        : null,
    [firestore, user]
  );

  const { data: entries, isLoading: entriesLoading } =
    useCollection<any>(timeEntriesRef);

  const today = format(new Date(), 'yyyy-MM-dd');

  const { totalHours, dailyBalance, totalBreakHours } = useMemo(() => {
    if (!entries) return { totalHours: 0, dailyBalance: 0, totalBreakHours: 0 };
    const todayEntries = entries
      .filter((entry) => entry.date === today && entry.timestamp)
      .sort((a, b) => a.timestamp.toMillis() - b.timestamp.toMillis());

    let workIntervals: { start: number; end: number }[] = [];
    let lastCheckIn: number | null = null;

    let totalBreakMillis = 0;
    let lastCheckOutTime: number | null = null;


    for (const entry of todayEntries) {
      if (entry.type === 'CHECK_IN') {
        if (lastCheckOutTime) {
          totalBreakMillis += entry.timestamp.toMillis() - lastCheckOutTime;
          lastCheckOutTime = null;
        }
        lastCheckIn = entry.timestamp.toMillis();
      } else if (entry.type === 'CHECK_OUT' && lastCheckIn) {
        workIntervals.push({
          start: lastCheckIn,
          end: entry.timestamp.toMillis(),
        });
        lastCheckIn = null;
        if(entry.reason !== 'End of day') {
            lastCheckOutTime = entry.timestamp.toMillis();
        }
      }
    }
    
    // If user is currently checked in, calculate work up to now.
    if (lastCheckIn) {
      workIntervals.push({ start: lastCheckIn, end: new Date().getTime() });
    }

    const totalWorkMillis = workIntervals.reduce(
      (acc, interval) => acc + (interval.end - interval.start),
      0
    );

    const hours = totalWorkMillis / (1000 * 60 * 60);
    const breakHours = totalBreakMillis / (1000 * 60 * 60);
    const balance = hours - requiredHoursToday;

    return { totalHours: hours, dailyBalance: balance, totalBreakHours: breakHours };
  }, [entries, today, requiredHoursToday, currentTime]);


  const monthlySummary = useMemo(() => {
    if (!entries) return { monthlyBalance: 0 };
    
    const now = new Date();
    const monthStart = startOfMonth(now);
    const todayDate = endOfDay(now); // process up to the end of today

    // Get all days from the start of the month until today
    const daysInMonthSoFar = eachDayOfInterval({ start: monthStart, end: todayDate });
    
    let totalMonthlyBalance = 0;

    for (const day of daysInMonthSoFar) {
      const dateStr = format(day, 'yyyy-MM-dd');
      const requiredHoursForDay = getRequiredHoursForDay(day);

      // If it's a non-working day, the balance effect is 0
      if (requiredHoursForDay === 0) {
        continue;
      }

      // Filter entries for the specific day
      const dayEntries = entries
        .filter((e) => e.date === dateStr && e.timestamp)
        .sort((a, b) => a.timestamp.toMillis() - b.timestamp.toMillis());
      
      let dailyTotalMillis = 0;
      let lastCheckIn: number | null = null;
      let isCurrentlyCheckedIn = false;

      for (const entry of dayEntries) {
        if (entry.type === 'CHECK_IN') {
          lastCheckIn = entry.timestamp.toMillis();
          isCurrentlyCheckedIn = true;
        } else if (entry.type === 'CHECK_OUT' && lastCheckIn) {
          dailyTotalMillis += entry.timestamp.toMillis() - lastCheckIn;
          lastCheckIn = null;
          isCurrentlyCheckedIn = false;
        }
      }

      // If it's today and the user is still checked in, count time up to now
      if (dateStr === today && isCurrentlyCheckedIn && lastCheckIn) {
        dailyTotalMillis += new Date().getTime() - lastCheckIn;
      }
      
      const dailyHoursWorked = dailyTotalMillis / (1000 * 60 * 60);
      const dailyBalance = dailyHoursWorked - requiredHoursForDay;
      
      totalMonthlyBalance += dailyBalance;
    }
    
    return { monthlyBalance: totalMonthlyBalance };
  }, [entries, holidays, currentTime]);


  const latestCheckIn = useMemo(
    () =>
      entries?.find(
        (entry) =>
          entry.type === 'CHECK_IN' && entry.date === today && entry.timestamp
      ),
    [entries, today]
  );

  const latestCheckOut = useMemo(
    () =>
      entries?.find(
        (entry) =>
          entry.type === 'CHECK_OUT' && entry.date === today && entry.timestamp
      ),
    [entries, today]
  );

  const isCheckedIn = useMemo(() => {
    if (!entries || entries.length === 0) return false;
    const latestEntry = entries[0];
    return latestEntry.type === 'CHECK_IN';
  }, [entries]);

  const endedDay = useMemo(() => {
    if (!latestCheckOut) return false;
    const latestEntryForToday = entries?.filter((e) => e.date === today)[0];
    return (
      latestEntryForToday?.type === 'CHECK_OUT' &&
      latestEntryForToday?.reason === 'End of day'
    );
  }, [entries, latestCheckOut, today]);

  useEffect(() => {
    if (isCheckedIn && latestCheckIn && latestCheckIn.timestamp) {
      setCheckInTime(latestCheckIn.timestamp.toDate());
    } else {
      setCheckInTime(null);
    }
  }, [isCheckedIn, latestCheckIn]);

  const handleCheckIn = () => {
    if (!user) return;
    const now = new Date();
    addDocumentNonBlocking(
      collection(firestore, 'users', user.uid, 'time_entries'),
      {
        userId: user.uid,
        date: format(now, 'yyyy-MM-dd'),
        timestamp: serverTimestamp(),
        type: 'CHECK_IN',
      }
    );
  };

  const handleCheckOut = (reason: string) => {
    if (!user) return;
    addDocumentNonBlocking(
      collection(firestore, 'users', user.uid, 'time_entries'),
      {
        userId: user.uid,
        date: format(new Date(), 'yyyy-MM-dd'),
        timestamp: serverTimestamp(),
        type: 'CHECK_OUT',
        reason: reason,
      }
    );
  };

  const handleDeleteEntry = (entryId: string) => {
    if (!user) return;
    const docRef = doc(firestore, 'users', user.uid, 'time_entries', entryId);
    deleteDocumentNonBlocking(docRef);
  };

  const handleManualEntry = (data: ManualEntryForm) => {
    if (!user) return;
    const entryDate = parseISO(data.dateTime);
    addDocumentNonBlocking(
      collection(firestore, 'users', user.uid, 'time_entries'),
      {
        userId: user.uid,
        date: format(entryDate, 'yyyy-MM-dd'),
        timestamp: Timestamp.fromDate(entryDate),
        type: data.type,
        reason: data.reason || null,
      }
    );
    manualForm.reset();
  };

  const handleUpdateEntry = (data: EditEntryForm) => {
    if (!user || !editingEntry) return;

    const docRef = doc(firestore, 'users', user.uid, 'time_entries', editingEntry.id);
    const updatedData: any = {
      timestamp: Timestamp.fromDate(data.timestamp),
      date: format(data.timestamp, 'yyyy-MM-dd'),
    };

    if (editingEntry.type === 'CHECK_OUT') {
      updatedData.reason = data.reason;
    }
    
    updateDoc(docRef, updatedData).catch(error => console.error("Error updating document:", error));

    setIsEditDialogOpen(false);
    setEditingEntry(null);
  };

  const handleAddLeaveDay = () => {
    if (!leaveDate) return;
    const dateStr = format(leaveDate, 'yyyy-MM-dd');
    const holidayDocRef = doc(firestore, 'holidays', dateStr);
    setDocumentNonBlocking(holidayDocRef, {
      name: 'Leave Day',
      date: dateStr,
    }, { merge: true });
  };
  
  const handleDeleteHoliday = (holidayId: string) => {
    const holidayDocRef = doc(firestore, 'holidays', holidayId);
    deleteDocumentNonBlocking(holidayDocRef);
  };


  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formatHours = (hours: number) => {
    const sign = hours < 0 ? '-' : '';
    const absHours = Math.abs(hours);
    const h = Math.floor(absHours);
    const m = Math.round((absHours - h) * 60);
    return `${sign}${h}h ${m}m`;
  };

  const handleExportCSV = () => {
    if (!entries) return;

    const headers = ['Type', 'Time', 'Reason'];
    const csvRows = [
      headers.join(','),
      ...entries.map((entry) =>
        [
          entry.type,
          entry.timestamp ? `"${format(entry.timestamp.toDate(), 'MMM d, yyyy HH:mm')}"` : 'Pending',
          entry.reason || 'N/A',
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvRows], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    if (link.href) {
      URL.revokeObjectURL(link.href);
    }
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.setAttribute('download', `time-entries-${today}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const expectedLeaveTime = useMemo(() => {
    if (!isCheckedIn || dailyBalance >= 0) {
      return null;
    }
    const remainingMillis = Math.abs(dailyBalance) * 60 * 60 * 1000;
    return addMilliseconds(new Date(), remainingMillis);
  }, [dailyBalance, isCheckedIn, currentTime]);


  const chartData = useMemo(() => {
    const worked = totalHours;
    const breaks = totalBreakHours;
    const remaining = Math.max(0, requiredHoursToday - totalHours);
    return [
      { type: "worked", value: worked, label: "Worked" },
      { type: "breaks", value: breaks, label: "Breaks" },
      { type: "remaining", value: remaining, label: "Remaining" },
    ];
  }, [totalHours, totalBreakHours, requiredHoursToday]);

  const chartConfig: ChartConfig = useMemo(() => ({
    worked: {
      label: "Worked",
      color: "hsl(var(--chart-1))",
    },
    breaks: {
      label: "Breaks",
      color: "hsl(var(--chart-3))",
    },
    remaining: {
      label: "Remaining",
      color: "hsl(var(--chart-2))",
    },
  }), []);


  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="bg-card border-b">
        <div className="container mx-auto p-4 flex justify-between items-center">
          <div className="flex items-center gap-4">
            <Clock className="w-8 h-8 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">
              Work Hours Calculator
            </h1>
          </div>
          <Button variant="outline" onClick={() => auth.signOut()}>
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </header>

      <main className="container mx-auto p-4 sm:p-6 md:p-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1">
            <div className="lg:sticky lg:top-8 space-y-8">
              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Clock /> Time Tracker
                  </CardTitle>
                  <CardDescription>
                    {isCheckedIn
                      ? 'You are currently checked in.'
                      : 'Click Check In to start your session.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col items-center justify-center gap-4">
                  <div className="text-5xl font-bold font-mono">
                    {format(currentTime, 'HH:mm:ss')}
                  </div>
                  {!isCheckedIn ? (
                    <Button
                      onClick={handleCheckIn}
                      className="w-full"
                      size="lg"
                      disabled={endedDay}
                    >
                      <LogIn className="mr-2 h-4 w-4" /> Check In
                    </Button>
                  ) : (
                    <div className="w-full space-y-2">
                      <Button
                        onClick={() => handleCheckOut('Short break')}
                        className="w-full"
                        size="lg"
                        variant="outline"
                      >
                        Short Break
                      </Button>
                      <Button
                        onClick={() => handleCheckOut('Lunch break')}
                        className="w-full"
                        size="lg"
                        variant="outline"
                      >
                        Lunch Break
                      </Button>
                      <Button
                        onClick={() => handleCheckOut('End of day')}
                        className="w-full"
                        size="lg"
                        variant="destructive"
                      >
                        <LogOut className="mr-2 h-4 w-4" /> End of Day
                      </Button>
                    </div>
                  )}
                  {checkInTime && (
                    <p className="text-sm text-muted-foreground">
                      Checked in at: {format(checkInTime, 'HH:mm')}
                    </p>
                  )}
                  {endedDay && !isCheckedIn && (
                    <p className="text-sm text-green-500">
                      You have ended your day. Well done!
                    </p>
                  )}
                </CardContent>
              </Card>

              <QuoteCard />

              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Plus /> Manual Entry
                  </CardTitle>
                  <CardDescription>
                    Add a past time entry.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={manualForm.handleSubmit(handleManualEntry)} className="space-y-4">
                    <div>
                      <Label htmlFor="dateTime">Date and Time</Label>
                      <Input id="dateTime" type="datetime-local" {...manualForm.register('dateTime')} />
                      {manualForm.formState.errors.dateTime && <p className="text-destructive text-sm mt-1">{manualForm.formState.errors.dateTime.message}</p>}
                    </div>
                    
                    <Controller
                        name="type"
                        control={manualForm.control}
                        render={({ field }) => (
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select entry type" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="CHECK_IN">Check In</SelectItem>
                                    <SelectItem value="CHECK_OUT">Check Out</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                    />
                    
                    {manualForm.watch('type') === 'CHECK_OUT' && (
                       <Controller
                        name="reason"
                        control={manualForm.control}
                        render={({ field }) => (
                            <Select onValueChange={field.onChange} defaultValue={field.value}>
                                <SelectTrigger>
                                    <SelectValue placeholder="Select a reason" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="Short break">Short break</SelectItem>
                                    <SelectItem value="Lunch break">Lunch break</SelectItem>
                                    <SelectItem value="End of day">End of day</SelectItem>
                                </SelectContent>
                            </Select>
                        )}
                    />
                    )}

                    <Button type="submit" className="w-full">
                      <Plus className="mr-2 h-4 w-4" /> Add Manual Entry
                    </Button>
                  </form>
                </CardContent>
              </Card>


              <Card className="shadow-lg card-to-print">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarDays /> Balance Overview
                  </CardTitle>
                  <CardDescription>
                    Your work hours balance.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div
                    className={`flex flex-col items-center justify-center p-4 rounded-lg ${
                      dailyBalance >= 0
                        ? 'bg-green-100 dark:bg-green-900/30'
                        : 'bg-red-100 dark:bg-red-900/30'
                    }`}
                  >
                    <CardDescription>Daily Balance</CardDescription>
                    <p
                      className={`text-2xl font-bold ${
                        dailyBalance >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatHours(dailyBalance)}
                    </p>
                  </div>
                  <div
                    className={`flex flex-col items-center justify-center p-4 rounded-lg ${
                      monthlySummary.monthlyBalance >= 0
                        ? 'bg-green-100 dark:bg-green-900/30'
                        : 'bg-red-100 dark:bg-red-900/30'
                    }`}
                  >
                    <CardDescription>Monthly Balance</CardDescription>
                    <p
                      className={`text-2xl font-bold ${
                        monthlySummary.monthlyBalance >= 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {formatHours(monthlySummary.monthlyBalance)}
                    </p>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-lg">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CalendarPlus /> Holidays & Leave
                  </CardTitle>
                  <CardDescription>
                    Manage non-working days.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div>
                        <Label>Add Leave Day</Label>
                        <div className="flex gap-2 mt-1">
                           <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant={"outline"}
                                className={cn(
                                  "w-full justify-start text-left font-normal",
                                  !leaveDate && "text-muted-foreground"
                                )}
                              >
                                <CalendarDays className="mr-2 h-4 w-4" />
                                {leaveDate ? format(leaveDate, "PPP") : <span>Pick a date</span>}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={leaveDate}
                                onSelect={setLeaveDate}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                          <Button onClick={handleAddLeaveDay}><Plus className="h-4 w-4" /></Button>
                        </div>
                    </div>
                    <div>
                      <h4 className="font-medium mb-2">Upcoming Holidays/Leave</h4>
                      <div className="space-y-2 max-h-32 overflow-y-auto">
                        {holidaysData && holidaysData.length > 0 ? holidaysData.sort((a,b) => parseISO(a.date).getTime() - parseISO(b.date).getTime()).map(h => (
                          <div key={h.id} className="text-sm p-2 bg-muted rounded-md flex justify-between items-center">
                            <span>{format(parseISO(h.date), 'MMMM d, yyyy')} - {h.name}</span>
                             <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                aria-label="Delete holiday"
                                onClick={() => handleDeleteHoliday(h.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                          </div>
                        )) : <p className="text-sm text-muted-foreground">No upcoming holidays.</p>}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
          <div className="lg:col-span-2 space-y-8" id="print-area">
            <h2 className="text-2xl font-bold hidden print-title">
              Work Hours Report for {user?.displayName} on {format(new Date(), 'eeee, MMM d')}
            </h2>

            <Card className="shadow-lg card-to-print">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase /> Today's Progress
                </CardTitle>
                 <CardDescription>
                  You have worked {formatHours(totalHours)} out of {formatHours(requiredHoursToday)} today.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col sm:flex-row items-center gap-6">
                 <ChartContainer config={chartConfig} className="mx-auto aspect-square h-[200px]">
                    <PieChart>
                      <ChartTooltip
                        cursor={false}
                        content={<ChartTooltipContent hideLabel />}
                      />
                      <Pie
                        data={chartData}
                        dataKey="value"
                        nameKey="type"
                        innerRadius={60}
                        strokeWidth={5}
                      >
                         {chartData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={chartConfig[entry.type as keyof typeof chartConfig]?.color}
                          />
                        ))}
                      </Pie>
                    </PieChart>
                  </ChartContainer>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
                      <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                        <CardDescription>Total Hours</CardDescription>
                        <p className="text-xl font-bold text-primary">
                          {formatHours(totalHours)}
                        </p>
                      </div>
                      <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                        <CardDescription>Total Break</CardDescription>
                        <p className="text-xl font-bold text-chart-3">
                           {formatHours(totalBreakHours)}
                        </p>
                      </div>
                      <div
                        className={`flex flex-col items-center justify-center p-4 rounded-lg ${
                          dailyBalance >= 0
                            ? 'bg-green-100 dark:bg-green-900/30'
                            : 'bg-red-100 dark:bg-red-900/30'
                        }`}
                      >
                        <CardDescription>Daily Balance</CardDescription>
                        <p
                          className={`text-xl font-bold ${
                            dailyBalance >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatHours(dailyBalance)}
                        </p>
                      </div>
                      <div className="flex flex-col items-center justify-center p-4 bg-secondary rounded-lg">
                          <CardDescription className="text-center">Leave Time</CardDescription>
                           <div className="w-24 text-center text-xl font-bold p-2">
                            {expectedLeaveTime ? (
                              format(expectedLeaveTime, 'HH:mm')
                            ) : dailyBalance >= 0 ? (
                              'Done!'
                            ) : (
                              '--:--'
                            )}
                          </div>
                      </div>
                       <div
                        className={`flex flex-col items-center justify-center p-4 rounded-lg ${
                          monthlySummary.monthlyBalance >= 0
                            ? 'bg-green-100 dark:bg-green-900/30'
                            : 'bg-red-100 dark:bg-red-900/30'
                        }`}
                      >
                        <CardDescription>Monthly Balance</CardDescription>
                        <p
                          className={`text-xl font-bold ${
                            monthlySummary.monthlyBalance >= 0
                              ? 'text-green-600 dark:text-green-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {formatHours(monthlySummary.monthlyBalance)}
                        </p>
                      </div>
                  </div>
              </CardContent>
            </Card>

            <Card className="shadow-lg card-to-print">
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Logged Entries</CardTitle>
                  <CardDescription>
                    A list of all your logged work sessions.
                  </CardDescription>
                </div>
                <div className="flex gap-2 no-print">
                  <Button variant="outline" size="sm" onClick={handleExportCSV}>
                    <FileDown className="mr-2 h-4 w-4" />
                    Export CSV
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => window.print()}
                  >
                    <Printer className="mr-2 h-4 w-4" />
                    Print
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="w-full overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead className="text-right no-print">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entriesLoading ? (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center h-24">
                            Loading entries...
                          </TableCell>
                        </TableRow>
                      ) : entries && entries.length > 0 ? (
                        entries.map((entry) => (
                          <TableRow key={entry.id}>
                            <TableCell>
                              <span
                                className={`px-2 py-1 rounded-full text-xs font-semibold ${
                                  entry.type === 'CHECK_IN'
                                    ? 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300'
                                    : 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300'
                                }`}
                              >
                                {entry.type.replace('_', ' ')}
                              </span>
                            </TableCell>
                            <TableCell>
                              {entry.timestamp
                                ? format(
                                    entry.timestamp.toDate(),
                                    'MMM d, yyyy HH:mm'
                                  )
                                : 'Pending...'}
                            </TableCell>
                            <TableCell>{entry.reason || 'N/A'}</TableCell>
                            <TableCell className="text-right no-print">
                               <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Edit entry"
                                onClick={() => {
                                  setEditingEntry(entry);
                                  setIsEditDialogOpen(true);
                                }}
                              >
                                <Pencil className="h-4 w-4 text-blue-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Delete entry"
                                onClick={() => handleDeleteEntry(entry.id)}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      ) : (
                        <TableRow>
                          <TableCell colSpan={4} className="text-center h-24">
                            No entries logged yet.
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>

      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Time Entry</DialogTitle>
          </DialogHeader>
          {editingEntry && (
            <form onSubmit={editForm.handleSubmit(handleUpdateEntry)} className="space-y-4">
              <div>
                <Label>Time</Label>
                <Controller
                  control={editForm.control}
                  name="timestamp"
                  render={({ field }) => (
                    <Input 
                      type="datetime-local" 
                      value={field.value ? format(field.value, "yyyy-MM-dd'T'HH:mm") : ''} 
                      onChange={(e) => field.onChange(new Date(e.target.value))}
                    />
                  )}
                />
              </div>

              {editingEntry.type === 'CHECK_OUT' && (
                <div>
                  <Label>Reason</Label>
                  <Controller
                    name="reason"
                    control={editForm.control}
                    render={({ field }) => (
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select a reason" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Short break">Short break</SelectItem>
                          <SelectItem value="Lunch break">Lunch break</SelectItem>
                          <SelectItem value="End of day">End of day</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                  />
                </div>
              )}
              <Button type="submit">Save Changes</Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
