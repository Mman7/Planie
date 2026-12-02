import { PortalHost } from "@rn-primitives/portal";
import { fireEvent, render, screen } from "@testing-library/react-native";
import * as React from "react";
import { View } from "react-native";
import { Button } from "./Button";
import { Checkbox } from "./checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { Input } from "./input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { Switch } from "./switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./tabs";
import { Text } from "./text";

jest.mock("@expo/vector-icons", () => ({
  Ionicons: () => null,
}));

describe("Planie React Native Reusables UI components", () => {
  it("renders Button and fires onPress callback", async () => {
    const onPress = jest.fn();
    await render(
      <Button onPress={onPress}>
        <Text>Create Project</Text>
      </Button>,
    );

    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("does not fire onPress when Button is disabled", async () => {
    const onPress = jest.fn();
    await render(<Button title="Disabled Action" disabled onPress={onPress} />);

    const button = screen.getByRole("button");
    expect(button.props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("handles Input value changes", async () => {
    const onChangeText = jest.fn();
    await render(<Input placeholder="Project name" value="" onChangeText={onChangeText} />);

    await fireEvent.changeText(screen.getByPlaceholderText("Project name"), "Mobile App Launch");
    expect(onChangeText).toHaveBeenCalledWith("Mobile App Launch");
  });

  it("toggles Checkbox state on press", async () => {
    const onCheckedChange = jest.fn();
    await render(<Checkbox checked={false} onCheckedChange={onCheckedChange} />);

    await fireEvent.press(screen.getByRole("checkbox"));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("toggles Switch state on press", async () => {
    const onCheckedChange = jest.fn();
    await render(<Switch checked={false} onCheckedChange={onCheckedChange} />);

    await fireEvent.press(screen.getByRole("switch"));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("opens and closes Dialog via PortalHost", async () => {
    await render(
      <>
        <Dialog>
          <DialogTrigger asChild>
            <Button title="Open Dialog" />
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Project Settings</DialogTitle>
            <DialogDescription>Manage project details.</DialogDescription>
            <DialogClose asChild>
              <Button title="Done" />
            </DialogClose>
          </DialogContent>
        </Dialog>
        <PortalHost />
      </>,
    );

    expect(screen.queryByText("Project Settings")).toBeNull();
    await fireEvent.press(screen.getByText("Open Dialog"));
    expect(screen.getByText("Project Settings")).toBeTruthy();
    await fireEvent.press(screen.getByText("Done"));
    expect(screen.queryByText("Project Settings")).toBeNull();
  });

  it("selects an option in Select", async () => {
    const measureSpy = jest.spyOn(View.prototype, "measure").mockImplementation((cb) => {
      cb(0, 0, 200, 46, 0, 100);
    });
    const onValueChange = jest.fn();
    await render(
      <>
        <Select onValueChange={onValueChange}>
          <SelectTrigger>
            <SelectValue placeholder="Choose status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="todo" label="To do">
              To do
            </SelectItem>
            <SelectItem value="done" label="Completed">
              Completed
            </SelectItem>
          </SelectContent>
        </Select>
        <PortalHost />
      </>,
    );

    await fireEvent.press(screen.getByText("Choose status"));
    await fireEvent.press(screen.getByText("Completed"));
    expect(onValueChange).toHaveBeenCalledWith({ value: "done", label: "Completed" });
    measureSpy.mockRestore();
  });

  it("switches active content in Tabs", async () => {
    function TabsHarness() {
      const [value, setValue] = React.useState("overview");
      return (
        <Tabs value={value} onValueChange={setValue}>
          <TabsList>
            <TabsTrigger value="overview">
              <Text>Overview</Text>
            </TabsTrigger>
            <TabsTrigger value="tasks">
              <Text>Tasks</Text>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="overview">
            <Text>Overview Panel</Text>
          </TabsContent>
          <TabsContent value="tasks">
            <Text>Tasks Panel</Text>
          </TabsContent>
        </Tabs>
      );
    }

    await render(<TabsHarness />);
    expect(screen.getByText("Overview Panel")).toBeTruthy();
    expect(screen.queryByText("Tasks Panel")).toBeNull();

    await fireEvent.press(screen.getByText("Tasks"));
    expect(screen.getByText("Tasks Panel")).toBeTruthy();
    expect(screen.queryByText("Overview Panel")).toBeNull();
  });
});
