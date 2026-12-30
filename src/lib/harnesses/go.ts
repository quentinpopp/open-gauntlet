import { pascalCase } from '../languages';
import type { TestCase } from '@/types';

/**
 * Go test harness. Methods are called via reflection, so a solution that lacks a
 * later-level method still compiles; optional arguments are variadic parameters.
 */

function goLiteral(value: unknown): string {
  if (value === null) return 'nil';
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return `[]any{${value.map(goLiteral).join(', ')}}`;
  const entries = Object.entries(value as Record<string, unknown>).map(([k, v]) => `${JSON.stringify(k)}: ${goLiteral(v)}`);
  return `map[string]any{${entries.join(', ')}}`;
}

export function generateGoHarness(className: string, testCases: TestCase[]): string {
  const testFunctions = testCases
    .map((tc, i) => tc.code
      ? `func __test${i}() {
${tc.code.go ?? 'panic("This test has no Go version")'}
}`
      : `func __operations${i}() [][]any {
	return [][]any{
${tc.operations.map((op) => `		{${[pascalCase(String(op[0])), ...op.slice(1)].map(goLiteral).join(', ')}},`).join('\n')}
	}
}`)
    .join('\n\n');

  return `package main

import (
	__json "encoding/json"
	"fmt"
	__io "io"
	__os "os"
	__reflect "reflect"
	__regexp "regexp"
	__runtime "runtime"
	__debug "runtime/debug"
	__strings "strings"
	"sync"
	"sync/atomic"
	"time"
)

var _ = fmt.Sprintf
var _ sync.WaitGroup
var _ atomic.Int64
var _ = time.Now

${testFunctions}

// Turns a value into plain JSON data
func __plain(value __reflect.Value) any {
	if !value.IsValid() {
		return nil
	}
	switch value.Kind() {
	case __reflect.Pointer, __reflect.Interface:
		if value.IsNil() {
			return nil
		}
		if err, ok := value.Interface().(error); ok {
			return err.Error()
		}
		return __plain(value.Elem())
	case __reflect.Slice, __reflect.Array:
		if value.Kind() == __reflect.Slice && value.IsNil() {
			return nil
		}
		list := []any{}
		for i := 0; i < value.Len(); i++ {
			list = append(list, __plain(value.Index(i)))
		}
		return list
	case __reflect.Map:
		if value.IsNil() {
			return nil
		}
		object := map[string]any{}
		for it := value.MapRange(); it.Next(); {
			object[fmt.Sprint(it.Key())] = __plain(it.Value())
		}
		return object
	case __reflect.Struct:
		// Exported fields in order, like a tuple
		list := []any{}
		for i := 0; i < value.NumField(); i++ {
			if value.Type().Field(i).IsExported() {
				list = append(list, __plain(value.Field(i)))
			}
		}
		return list
	case __reflect.Bool:
		return value.Bool()
	case __reflect.Int, __reflect.Int8, __reflect.Int16, __reflect.Int32, __reflect.Int64:
		return value.Int()
	case __reflect.Uint, __reflect.Uint8, __reflect.Uint16, __reflect.Uint32, __reflect.Uint64:
		return value.Uint()
	case __reflect.Float32, __reflect.Float64:
		return value.Float()
	case __reflect.String:
		return value.String()
	}
	return fmt.Sprint(value)
}

func __toJSON(value any) string {
	encoded, err := __json.Marshal(__plain(__reflect.ValueOf(value)))
	if err != nil {
		return fmt.Sprintf("%q", err.Error())
	}
	return string(encoded)
}

// Assertions for tests written as code; values are compared by their JSON form
func assertEquals(expected any, actual any) {
	// A nil slice or map is as good as an empty one
	if e, a := __toJSON(expected), __toJSON(actual); e != a && !(a == "null" && (e == "[]" || e == "{}")) {
		panic("AssertionError: expected " + e + ", got " + a)
	}
}

func assertNull(actual any) {
	assertEquals(nil, actual)
}

// Panics raised on purpose count; runtime errors such as a nil map write do not
func assertRaises(block func()) {
	raised := func() (raised bool) {
		defer func() {
			if value := recover(); value != nil {
				if _, crash := value.(__runtime.Error); crash || value == "not implemented" {
					panic(value)
				}
				raised = true
			}
		}()
		block()
		return false
	}()
	if !raised {
		panic("AssertionError: expected a panic, but nothing was raised")
	}
}

func assertFasterThan(start time.Time, limit float64) {
	if seconds := time.Since(start).Seconds(); seconds >= limit {
		panic(fmt.Sprintf("AssertionError: took %.2fs, limit is %.1fs", seconds, limit))
	}
}

// Converts test data to the parameter type the solution declares
func __convert(value any, target __reflect.Type) __reflect.Value {
	if value == nil {
		return __reflect.Zero(target)
	}
	source := __reflect.ValueOf(value)
	switch {
	case target.Kind() == __reflect.Pointer:
		pointer := __reflect.New(target.Elem())
		pointer.Elem().Set(__convert(value, target.Elem()))
		return pointer
	case source.Type().AssignableTo(target):
		return source
	case target.Kind() == __reflect.Slice && source.Kind() == __reflect.Slice:
		list := __reflect.MakeSlice(target, source.Len(), source.Len())
		for i := 0; i < source.Len(); i++ {
			list.Index(i).Set(__convert(source.Index(i).Interface(), target.Elem()))
		}
		return list
	case target.Kind() == __reflect.Map && source.Kind() == __reflect.Map:
		object := __reflect.MakeMap(target)
		for it := source.MapRange(); it.Next(); {
			object.SetMapIndex(__convert(it.Key().Interface(), target.Key()), __convert(it.Value().Interface(), target.Elem()))
		}
		return object
	case source.Kind() != __reflect.String && source.Type().ConvertibleTo(target):
		return source.Convert(target)
	}
	panic(fmt.Sprintf("cannot pass %v (%T) as %v", value, value, target))
}

func __call(instance any, name string, args []any) any {
	method := __reflect.ValueOf(instance).MethodByName(name)
	if !method.IsValid() {
		panic(fmt.Sprintf("No method %s on %T", name, instance))
	}
	signature := method.Type()
	fixed := signature.NumIn()
	if signature.IsVariadic() {
		fixed--
	}
	if len(args) < fixed || (!signature.IsVariadic() && len(args) > fixed) {
		panic(fmt.Sprintf("%s takes %d argument(s), the test passes %d", name, fixed, len(args)))
	}
	values := []__reflect.Value{}
	for i, arg := range args {
		if i < fixed {
			values = append(values, __convert(arg, signature.In(i)))
		} else {
			values = append(values, __convert(arg, signature.In(fixed).Elem()))
		}
	}
	results := method.Call(values)
	if len(results) == 0 {
		return nil
	}
	return results[0].Interface()
}

type __result struct {
	Actuals []__json.RawMessage \`json:"actuals"\`
	Error   *string             \`json:"error"\`
	Stdout  string              \`json:"stdout"\`
}

var __solutionLine = __regexp.MustCompile(\`solution\\.go:(\\d+)\`)

func __run(operations [][]any, codeTest func()) (result __result) {
	result.Actuals = []__json.RawMessage{}
	console := __os.Stdout
	// Always the same file: a test that is stopped can't clean up
	captured, err := __os.Create("harness.stdout")
	if err != nil {
		panic(err)
	}
	__os.Stdout = captured
	defer func() {
		if value := recover(); value != nil {
			message := fmt.Sprint(value)
			if line := __solutionLine.FindStringSubmatch(string(__debug.Stack())); line != nil {
				message += " (line " + line[1] + ")"
			}
			message = __strings.TrimSpace(message)
			result.Error = &message
		}
		__os.Stdout = console
		captured.Seek(0, __io.SeekStart)
		output, _ := __io.ReadAll(captured)
		result.Stdout = string(output)
		captured.Close()
		__os.Remove(captured.Name())
	}()
	if codeTest != nil {
		codeTest()
	}
	var instance any
	for _, operation := range operations {
		name := operation[0].(string)
		if name == "Init" {
			instance = New${className}()
			result.Actuals = append(result.Actuals, __json.RawMessage("null"))
		} else {
			// Serialized right away so later mutations can't change earlier results
			result.Actuals = append(result.Actuals, __json.RawMessage(__toJSON(__call(instance, name, operation[1:]))))
		}
	}
	return result
}

func main() {
	tests := []func() __result{
${testCases.map((tc, i) => tc.code ? `		func() __result { return __run(nil, __test${i}) },` : `		func() __result { return __run(__operations${i}(), nil) },`).join('\n')}
	}
	first := 0
	fmt.Sscan(__os.Getenv("GAUNTLET_FIRST_TEST"), &first)
	for i := first; i < len(tests); i++ {
		fmt.Printf("\\n__HARNESS_TEST__ %d\\n", i)
		encoded, err := __json.Marshal(tests[i]())
		if err != nil {
			panic(err)
		}
		fmt.Printf("\\n__HARNESS_RESULT__ %d %s\\n", i, encoded)
	}
}
`;
}
