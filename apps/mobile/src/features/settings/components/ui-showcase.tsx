import { Ionicons } from "@expo/vector-icons";
import { TaskStatus } from "@repo/shared";
import * as React from "react";
import { ScrollView, View } from "react-native";
import { PageHeader } from "@/components/layout/page-header";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  type Option,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { colors, taskStatusColors } from "@/constants/theme";

const PRIORITY_OPTIONS: NonNullable<Option>[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

function ButtonsShowcase() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Buttons</CardTitle>
        <CardDescription>Variants and sizes for mobile touch targets.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3">
        <View className="flex-row flex-wrap gap-2">
          <Button variant="default">
            <Text>Default</Text>
          </Button>
          <Button variant="secondary">
            <Text>Secondary</Text>
          </Button>
          <Button variant="destructive">
            <Text>Destructive</Text>
          </Button>
          <Button variant="outline">
            <Text>Outline</Text>
          </Button>
          <Button variant="ghost">
            <Text>Ghost</Text>
          </Button>
          <Button variant="link">
            <Text>Link</Text>
          </Button>
        </View>
        <Separator />
        <View className="flex-row flex-wrap items-center gap-2">
          <Button size="sm">
            <Text>Small</Text>
          </Button>
          <Button size="default">
            <Text>Default</Text>
          </Button>
          <Button size="lg">
            <Text>Large</Text>
          </Button>
          <Button size="icon" accessibilityLabel="Add item">
            <Ionicons name="add" size={18} color={colors.light.primaryForeground} />
          </Button>
          <Button disabled>
            <Text>Disabled</Text>
          </Button>
        </View>
      </CardContent>
    </Card>
  );
}

function FormInputsShowcase() {
  const [name, setName] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [checked, setChecked] = React.useState(true);
  const [enabled, setEnabled] = React.useState(false);
  const [priority, setPriority] = React.useState<Option>(PRIORITY_OPTIONS[1]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Form Controls</CardTitle>
        <CardDescription>Inputs, textarea, checkbox, switch, and select.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3">
        <View className="gap-1.5">
          <Label nativeID="showcase-project-name">Project name</Label>
          <Input
            aria-labelledby="showcase-project-name"
            placeholder="e.g. Mobile App Launch"
            value={name}
            onChangeText={setName}
          />
        </View>
        <View className="gap-1.5">
          <Label nativeID="showcase-notes">Notes</Label>
          <Textarea
            aria-labelledby="showcase-notes"
            placeholder="Describe goals and milestones..."
            value={notes}
            onChangeText={setNotes}
          />
        </View>
        <View className="gap-1.5">
          <Label nativeID="showcase-priority">Priority</Label>
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger aria-labelledby="showcase-priority">
              <SelectValue placeholder="Select priority" />
            </SelectTrigger>
            <SelectContent>
              {PRIORITY_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value} label={opt.label}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </View>
        <View className="flex-row items-center justify-between pt-1">
          <View className="flex-row items-center gap-2.5">
            <Checkbox checked={checked} onCheckedChange={setChecked} />
            <Text className="text-sm font-medium">Auto-schedule tasks</Text>
          </View>
          <Switch checked={enabled} onCheckedChange={setEnabled} />
        </View>
      </CardContent>
    </Card>
  );
}

function BadgesAndTabsShowcase() {
  const [tab, setTab] = React.useState("overview");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Badges & Tabs</CardTitle>
        <CardDescription>Status badges and controlled tab navigation.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3">
        <View className="flex-row flex-wrap gap-2">
          <Badge variant="default" label="Default" />
          <Badge variant="secondary" label="Secondary" />
          <Badge variant="outline" label="Outline" />
          <Badge variant="success" label={taskStatusColors[TaskStatus.Completed].label} />
          <Badge variant="warning" label={taskStatusColors[TaskStatus.InReview].label} />
          <Badge variant="destructive" label={taskStatusColors[TaskStatus.Cancelled].label} />
        </View>
        <Separator />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="overview">
              <Text>Overview</Text>
            </TabsTrigger>
            <TabsTrigger value="tasks">
              <Text>Tasks</Text>
            </TabsTrigger>
            <TabsTrigger value="board">
              <Text>Board</Text>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <Text variant="muted">Overview tab content with project health summary.</Text>
          </TabsContent>
          <TabsContent value="tasks">
            <Text variant="muted">Tasks tab content showing active phases.</Text>
          </TabsContent>
          <TabsContent value="board">
            <Text variant="muted">Board tab content for status columns.</Text>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}

function OverlaysShowcase() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Overlays</CardTitle>
        <CardDescription>Dialog, Alert Dialog, Dropdown Menu, Sheet, and Popover.</CardDescription>
      </CardHeader>
      <CardContent className="flex-row flex-wrap gap-2">
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm">
              <Text>Open Dialog</Text>
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Project Details</DialogTitle>
              <DialogDescription>Edit summary or invite collaborators.</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" size="sm">
                  <Text>Close</Text>
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="destructive" size="sm">
              <Text>Alert Dialog</Text>
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete this task?</AlertDialogTitle>
              <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>
                <Text>Cancel</Text>
              </AlertDialogCancel>
              <AlertDialogAction>
                <Text>Delete</Text>
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="sm">
              <Text>Menu</Text>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>Actions</DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem>
              <Text>Transform with AI</Text>
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive">
              <Text>Archive project</Text>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline" size="sm">
              <Text>Open Sheet</Text>
            </Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Quick Actions</SheetTitle>
              <SheetDescription>Bottom sheet for mobile-friendly workflows.</SheetDescription>
            </SheetHeader>
            <SheetFooter>
              <SheetClose asChild>
                <Button>
                  <Text>Done</Text>
                </Button>
              </SheetClose>
            </SheetFooter>
          </SheetContent>
        </Sheet>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" size="sm">
              <Ionicons name="sparkles-outline" size={15} color={colors.light.primary} />
              <Text>Popover</Text>
            </Button>
          </PopoverTrigger>
          <PopoverContent>
            <Text className="text-sm font-medium">AI Assistant Tip</Text>
            <Text variant="muted">Use natural language to break down complex phases.</Text>
          </PopoverContent>
        </Popover>
      </CardContent>
    </Card>
  );
}

function StatesShowcase() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Loading & Empty States</CardTitle>
        <CardDescription>Spinner, skeleton placeholders, and avatar.</CardDescription>
      </CardHeader>
      <CardContent className="gap-3">
        <View className="flex-row items-center gap-3">
          <Avatar alt="Demo Planner">
            <AvatarFallback>
              <Text className="text-xs font-bold text-primary">DP</Text>
            </AvatarFallback>
          </Avatar>
          <View className="flex-1 gap-1.5">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </View>
          <Spinner label="Syncing" />
        </View>
      </CardContent>
      <CardFooter>
        <Text variant="muted">No pending notifications.</Text>
      </CardFooter>
    </Card>
  );
}

export function UIShowcaseScreen() {
  return (
    <ScrollView className="flex-1 bg-background" contentContainerClassName="gap-4 p-4 pb-10">
      <PageHeader title="Planie UI System" subtitle="React Native Reusables component showcase." />
      <ButtonsShowcase />
      <FormInputsShowcase />
      <BadgesAndTabsShowcase />
      <OverlaysShowcase />
      <StatesShowcase />
    </ScrollView>
  );
}
